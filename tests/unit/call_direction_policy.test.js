const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { canInitiateCall } = require('../../services/callDirectionPolicy');
const { getMessagingRole } = require('../../utils/messagingRoles');
const { resolveCallPeer } = require('../../utils/callSignalingPolicy');
const { buildConversationId } = require('../../utils/chatConversationId');

test('call direction preserves teacher-student calling in either direction', () => {
  assert.equal(canInitiateCall({ role: 'student' }, 'teacher'), true);
  assert.equal(canInitiateCall({ role: 'teacher' }, 'student'), true);
});

test('only support agents can initiate calls to students', () => {
  assert.equal(canInitiateCall({ role: 'admin', adminRole: 'SUPPORT' }, 'student'), true);
  assert.equal(canInitiateCall({ role: 'admin', adminRole: 'SUPPORT_AGENT' }, 'student'), true);
  assert.equal(canInitiateCall({ role: 'student' }, 'staff'), false);
  assert.equal(canInitiateCall({ role: 'staff', adminRole: 'STAFF' }, 'student'), false);
  assert.equal(canInitiateCall({ role: 'admin', adminRole: 'SUPPORT' }, 'teacher'), false);
  assert.equal(getMessagingRole({ role: 'admin', adminRole: 'SUPPORT_AGENT' }), 'staff');
});

test('socket call invitations enforce the direction policy server-side', () => {
  const server = fs.readFileSync(path.join(__dirname, '../../server.js'), 'utf8');
  assert.ok(server.includes("require('./services/callDirectionPolicy')"));
  assert.ok(server.includes('canInitiateCall(socket.user, peerToken.role)'));
});

test('support signaling resolves a staff-to-student conversation peer', () => {
  const supportId = '507f1f77bcf86cd799439011';
  const studentId = '507f1f77bcf86cd799439012';
  const conversationId = buildConversationId('staff', supportId, 'student', studentId);
  const peer = resolveCallPeer(
    { id: supportId, role: 'admin', adminRole: 'SUPPORT' },
    conversationId,
  );
  assert.equal(peer.id, studentId);
  assert.equal(peer.role, 'student');
});

test('web call client enables support-agent call capability and canonical staff role', () => {
  const webCallManager = fs.readFileSync(path.join(__dirname, '../../client/src/components/WebCallManager.jsx'), 'utf8');
  const webRoles = fs.readFileSync(path.join(__dirname, '../../client/src/lib/messagingRoles.js'), 'utf8');
  assert.ok(webCallManager.includes("meRole === 'staff'"));
  assert.ok(webRoles.includes('user.adminRole === "SUPPORT_AGENT"'));
  assert.ok(webCallManager.includes("meRole === 'student' && caller.role === 'staff'"));
});

test('mobile incoming call overlay accepts support staff callers for students', () => {
  const rootNavigator = fs.readFileSync(path.join(__dirname, '../../thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx'), 'utf8');
  assert.ok(rootNavigator.includes("user.role === 'student' && caller.role === 'staff'"));
  assert.ok(rootNavigator.includes('Nghe máy'));
});

test('native call RTC fails gracefully in Expo Go instead of crashing', () => {
  const callRtc = fs.readFileSync(path.join(__dirname, '../../thang-tin-hoc-mobile/src/services/callRtc.native.ts'), 'utf8');
  const callScreen = fs.readFileSync(path.join(__dirname, '../../thang-tin-hoc-mobile/src/screens/CallScreen.tsx'), 'utf8');
  const rootNavigator = fs.readFileSync(path.join(__dirname, '../../thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx'), 'utf8');
  assert.ok(callRtc.includes('Expo Go chưa hỗ trợ cuộc gọi thoại'));
  assert.ok(callScreen.includes('không chạy trong Expo Go'));
  assert.ok(rootNavigator.includes('Chưa hỗ trợ gọi thoại trong Expo Go'));
});

test('incoming call pushes stay visible when Mobile app is active or backgrounded', () => {
  const pushNotifications = fs.readFileSync(path.join(__dirname, '../../thang-tin-hoc-mobile/src/services/mobilePushNotifications.ts'), 'utf8');
  const rootNavigator = fs.readFileSync(path.join(__dirname, '../../thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx'), 'utf8');
  assert.ok(pushNotifications.includes('shouldShowBanner: true'));
  assert.ok(pushNotifications.includes('shouldShowList: true'));
  assert.ok(pushNotifications.includes('shouldPlaySound: isIncomingCall'));
  assert.ok(rootNavigator.includes("user.role === 'student' && callerRole === 'staff'"));
});

test('recipient reject ends the call at once and keeps the reason on screen long enough to read', () => {
  const server = fs.readFileSync(path.join(__dirname, '../../server.js'), 'utf8');
  const webCall = fs.readFileSync(path.join(__dirname, '../../client/src/components/WebCallManager.jsx'), 'utf8');
  const mobileCall = fs.readFileSync(path.join(__dirname, '../../thang-tin-hoc-mobile/src/screens/CallScreen.tsx'), 'utf8');
  assert.ok(server.includes("finishCall(call, 'call:rejected', 'declined'"));
  assert.ok(server.includes("io.to([call.callerSocketRoom, call.peerSocketRoom]).emit('call:ended'"));
  assert.ok(server.includes("senderId !== call.peer.id"));
  assert.ok(/setCallStatus\('Cuộc gọi bị từ chối'\);\s+scheduleModalClose\(2000\)/.test(webCall));
  assert.ok(/setStatus\('Cuộc gọi bị từ chối'\);\s+scheduleClose\(2000\)/.test(mobileCall));
});

test('call history distinguishes caller rejection from recipient rejection', () => {
  const mobileCallHistory = fs.readFileSync(path.join(__dirname, '../../thang-tin-hoc-mobile/src/services/callHistoryApi.ts'), 'utf8');
  const webCallStatus = fs.readFileSync(path.join(__dirname, '../../client/src/utils/callStatus.js'), 'utf8');
  const mobileCallHistoryScreen = fs.readFileSync(path.join(__dirname, '../../thang-tin-hoc-mobile/src/screens/CallHistoryScreen.tsx'), 'utf8');
  assert.ok(mobileCallHistory.includes("'Bạn đã từ chối cuộc gọi'"));
  assert.ok(mobileCallHistory.includes("'Người nhận đã từ chối cuộc gọi'"));
  assert.ok(webCallStatus.includes("'Bạn đã từ chối cuộc gọi'"));
  assert.ok(webCallStatus.includes("'Người nhận đã từ chối cuộc gọi'"));
  assert.ok(mobileCallHistoryScreen.includes('Người nhận đã từ chối cuộc gọi'));
});

test('support staff conversations load call history into chat', () => {
  const callRoutes = fs.readFileSync(path.join(__dirname, '../../routes/callRoutes.js'), 'utf8');
  const webInbox = fs.readFileSync(path.join(__dirname, '../../client/src/components/Inbox.jsx'), 'utf8');
  const mobileMessages = fs.readFileSync(path.join(__dirname, '../../thang-tin-hoc-mobile/src/screens/MessageScreens.tsx'), 'utf8');
  const mobileCallHistory = fs.readFileSync(path.join(__dirname, '../../thang-tin-hoc-mobile/src/services/callHistoryApi.ts'), 'utf8');
  assert.ok(callRoutes.includes("['student', 'teacher', 'staff'].includes(role)"));
  assert.ok(webInbox.includes("['student', 'teacher', 'staff', 'support'].includes"));
  assert.ok(mobileMessages.includes("|| !['student', 'teacher', 'staff'].includes"));
  assert.ok(mobileCallHistory.includes("'staff'"));
});

test('Mobile reconnects socket and push stays registered on foreground', () => {
  const authContext = fs.readFileSync(path.join(__dirname, '../../thang-tin-hoc-mobile/src/app/AuthContext.tsx'), 'utf8');
  const pushNotifications = fs.readFileSync(path.join(__dirname, '../../thang-tin-hoc-mobile/src/services/mobilePushNotifications.ts'), 'utf8');
  assert.ok(authContext.includes("AppState.addEventListener('change'"));
  assert.ok(pushNotifications.includes('ensureMobilePushPermissionOnSignIn'));
  assert.ok(pushNotifications.includes('shouldShowBanner: true'));
});

test('incoming call dialogs use center branding and support-specific caller labels', () => {
  const rootNavigator = fs.readFileSync(path.join(__dirname, '../../thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx'), 'utf8');
  const webCall = fs.readFileSync(path.join(__dirname, '../../client/src/components/WebCallManager.jsx'), 'utf8');
  assert.ok(rootNavigator.includes("require('../../assets/logo.png')"));
  assert.ok(rootNavigator.includes('TRUNG TÂM THẮNG TIN HỌC'));
  assert.ok(rootNavigator.includes("incomingCall.callerRole === 'staff'"));
  assert.ok(webCall.includes('/brand/logo-badge.webp'));
  assert.ok(webCall.includes('TRUNG TÂM THẮNG TIN HỌC'));
});

test('Web and Mobile notification sounds are boosted for audibility', () => {
  const webCall = fs.readFileSync(path.join(__dirname, '../../client/src/components/WebCallManager.jsx'), 'utf8');
  const mobileEffects = fs.readFileSync(path.join(__dirname, '../../thang-tin-hoc-mobile/src/components/MobileSoundEffects.tsx'), 'utf8');
  const mobileDewSounds = fs.readFileSync(path.join(__dirname, '../../thang-tin-hoc-mobile/src/utils/dewNotificationSounds.ts'), 'utf8');
  const webLessonSounds = fs.readFileSync(path.join(__dirname, '../../client/src/utils/sound.js'), 'utf8');
  assert.ok(webCall.includes("mode === 'incoming' ? 0.20"));
  assert.ok(mobileEffects.includes('player.volume = 1'));
  assert.ok(mobileDewSounds.includes('player.volume = getEffectGain()'));
  assert.ok(webLessonSounds.includes('gain.gain.setValueAtTime(0.55'));
});
