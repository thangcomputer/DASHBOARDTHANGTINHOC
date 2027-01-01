import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('mobile SupportEntryScreen renders a concise support hub without the old modal', () => {
  const src = read('thang-tin-hoc-mobile/src/screens/SupportEntryScreen.tsx');

  for (const expected of [
    'Trung tâm hỗ trợ',
    'Gợi ý nhanh',
    'Hỏi AI',
    'Chuyên viên hỗ trợ',
    'Giải thích kiến thức Tin học, gợi ý cách làm bài và hướng dẫn sử dụng các tính năng trong ứng dụng.',
    'Tư vấn lộ trình học, hỗ trợ tài khoản và khóa học, đồng hành xử lý các vấn đề cần trao đổi trực tiếp.',
    'Câu hỏi thường gặp',
    'support@giasutinhoc24h.com',
    '08:00 – 21:30 hàng ngày',
    'AI_SUPPORT_WELCOME_CHIPS',
    'initialPrompt',
  ]) {
    assert.ok(src.includes(expected), `Expected SupportEntryScreen to include: ${expected}`);
  }

  assert.match(src, /welcomeChips\.slice\(0,\s*2\)\.map/);
  assert.ok(!src.includes('Trò chuyện trực tiếp 1-1'));
  assert.ok(
    !src.includes('Bạn muốn trò chuyện với ai?'),
    'Old intermediate support modal should be removed',
  );
  assert.ok(!src.includes('styles.agentInfoBox'), 'Duplicate specialist info row should be removed');
  assert.ok(!src.includes('No specialist is assigned yet.'));
  assert.ok(!src.includes('isFreeLockedStaff'));
  assert.ok(src.includes('designatedAgent?.name || t'));
});

test('web SupportEntryPage keeps the same concise support options and quick contacts', () => {
  const src = read('client/src/components/SupportEntryPage.jsx');

  for (const expected of [
    'Trung tâm hỗ trợ',
    'Gợi ý nhanh',
    'Hỏi AI',
    'Chuyên viên hỗ trợ',
    'Get IT concepts explained, ideas for solving assignments, and guidance on using app features.',
    'Get advice on your learning path, help with your account or courses, and personal support for issues that need a specialist.',
    'Câu hỏi thường gặp',
    'href="tel:0984623486"',
    'href="mailto:support@giasutinhoc24h.com"',
  ]) {
    assert.ok(src.includes(expected), `Expected SupportEntryPage to include: ${expected}`);
  }

  assert.match(src, /welcomeChips\.slice\(0,\s*2\)\.map/);
  assert.ok(!src.includes('học phí'));
  assert.ok(
    !src.includes('border-sky-200 bg-sky-50/70'),
    'Duplicate specialist info row should be removed',
  );
  assert.ok(!src.includes('Chưa có chuyên viên phụ trách.'));
  assert.ok(src.includes('designatedAgent?.name || t'));
});

test('free accounts are not blocked from support messaging endpoints', () => {
  const authSrc = read('middleware/auth.js');
  const socketSrc = read('middleware/socketAuth.js');
  const mobileApiSrc = read('thang-tin-hoc-mobile/src/services/messageApi.ts');
  const mockSrc = read('thang-tin-hoc-mobile/src/services/mockService.ts');

  const lockedBlock = authSrc.match(/const locked = \[([\s\S]*?)\];/)?.[1] || '';
  assert.ok(!lockedBlock.includes("'/api/messages'"), 'Free-account middleware must not block the support messaging API.');
  assert.ok(lockedBlock.includes("'/api/calls'"), 'Free accounts still cannot use calls.');
  assert.ok(!lockedBlock.includes("'/api/ai-support'"), 'Free-account middleware must not block the AI support service.');
  assert.match(socketSrc, /\&\& user\.accountLocked/);
  assert.ok(mobileApiSrc.includes('export async function getSupportMessageContacts'));
  assert.ok(mockSrc.includes('getSupportMessageContacts(user)'));
});

test('support can open student course details and free AI remains limited to two answers', () => {
  const messageScreen = read('thang-tin-hoc-mobile/src/screens/MessageScreens.tsx');
  const quickAi = read('thang-tin-hoc-mobile/src/components/QuickAiPopupModal.tsx');
  const aiService = read('services/aiSupportService.js');
  const studentRoute = read('routes/studentRoutes.js');

  assert.match(messageScreen, /const canViewStudentCard\s*=[\s\S]*adminRole === 'SUPPORT_AGENT'/);
  assert.match(messageScreen, /studentCard\.data\.isRegistered[\s\S]*studentCard\.data\.courseNames\.join\(', '\)/);
  assert.ok(quickAi.includes("navigateTab('Messages')"));
  assert.ok(!quickAi.includes("navigateTab('Messages', freeLocked)"));
  assert.ok(!quickAi.includes("targetTab === 'Messages'"));
  assert.ok(!quickAi.includes("targetStack === 'Support'"));
  assert.match(messageScreen, /const aiQuotaLocked = isAiSupportConversation && aiQuota\.isOutOfQuota/);
  // Lời báo hết lượt nằm trong khối dùng chung thay cho ô nhập.
  assert.ok(messageScreen.includes('<AiQuotaOutNotice'));
  assert.ok(read('thang-tin-hoc-mobile/src/components/ai/AiQuotaOutNotice.tsx').includes('Bạn đã dùng hết lượt hỏi AI hôm nay'));
  assert.ok(quickAi.includes('disabled={!canSend || asking || questionQuotaBlocked}'));
  assert.ok(aiService.includes("pickFirstEnv('AI_SUPPORT_QUESTION_DAILY_LIMIT_FREE_STUDENT'), 2"));
  assert.match(studentRoute, /isAdminOrStaff\s*=.*isSupportViewer/);
});

test('Conversation route and screen wire initialPrompt auto-send cleanly', () => {
  const typesSrc = read('thang-tin-hoc-mobile/src/navigation/types.ts');
  const msgSrc = read('thang-tin-hoc-mobile/src/screens/MessageScreens.tsx');

  assert.match(typesSrc, /Conversation:\s*\{[\s\S]*initialPrompt\?:\s*string;/);
  assert.ok(msgSrc.includes('route.params.initialPrompt'));
  assert.ok(msgSrc.includes('sentInitialPromptRef'));
  assert.ok(msgSrc.includes('void send(prompt)'));
  assert.ok(msgSrc.includes("pinnedMessage.attachmentType === 'image'"));
  assert.ok(msgSrc.includes('Math.min(188, windowWidth - 32)'));
  assert.ok(msgSrc.includes("Platform.OS !== 'web'"));
  assert.ok(msgSrc.includes('setReactionPopupMsgId((current) => current === message.id ? null : message.id)'));
  assert.ok(msgSrc.includes("bubbleWrapOther: { width: 'auto'"));
  assert.ok(msgSrc.includes("messageMineContainer: { maxWidth: '96%'"));
  assert.ok(msgSrc.includes("bubbleWrapOther: { width: 'auto', maxWidth: '100%'"));
  assert.ok(msgSrc.includes("messageOtherContainer: { flex: 1, width: '100%', maxWidth: '100%'"));
  assert.ok(msgSrc.includes('multiline'));
  assert.ok(msgSrc.includes("replace(/\\r\\n?/g, '\\n')"));
  assert.ok(msgSrc.includes("textAlignVertical: 'center'"));
  assert.ok(msgSrc.includes('includeFontPadding: false'));
});

test('free students can enter support while other free-tier sections remain locked', () => {
  const mobileNav = read('thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx');
  const mobileSupport = read('thang-tin-hoc-mobile/src/screens/SupportEntryScreen.tsx');
  const mobileMessages = read('thang-tin-hoc-mobile/src/screens/MessageScreens.tsx');
  const mobileMessageService = read('thang-tin-hoc-mobile/src/services/mockService.ts');
  const webSidebar = read('client/src/components/AppSidebar.jsx');
  const webApp = read('client/src/App.jsx');
  const mobileLocks = mobileNav.match(/const FREE_LOCKED_DESTINATIONS = new Set<string>\(\[([^\]]*)\]\);/);
  const webLocks = webSidebar.match(/const freeLockKeys = new Set\(\[([^\]]*)\]\);/);

  assert.ok(mobileLocks, 'Mobile free-tier navigation locks should be configured');
  assert.ok(webLocks, 'Web free-tier navigation locks should be configured');
  assert.ok(!mobileLocks[1].includes("'Support'"));
  assert.ok(!webLocks[1].includes("'support'"));
  assert.ok(!mobileLocks[1].includes("'Messages'"));
  assert.ok(!webLocks[1].includes("'inbox'"));
  assert.ok(!mobileSupport.includes('Hỗ trợ 1-1 dành cho học viên khóa học chính thức.'));
  assert.ok(mobileSupport.includes('messageService.supportContacts(user)'));
  assert.ok(mobileSupport.includes('SOCKET_EVENTS.ONLINE_USERS'));
  assert.ok(mobileSupport.includes('designatedAgentOnline'));
  assert.ok(mobileMessages.includes('messageService.supportContacts(user)'));
  assert.ok(!mobileMessages.includes('Vui lòng đăng ký gói khóa học để mở khóa nhắn tin'));
  assert.ok(!mobileMessages.includes('Tính năng nhắn tin trực tiếp cùng Giảng viên chỉ dành cho'));
  assert.match(mobileMessages, /composerBar:\s*\{[^}]*marginHorizontal:\s*10[^}]*marginBottom:\s*8/);
  const conversationsBlock = mobileMessageService.slice(
    mobileMessageService.indexOf('async conversations'),
    mobileMessageService.indexOf('async supportContacts'),
  );
  assert.ok(!conversationsBlock.includes('isFreePortalWithoutRealCourse(user)'), 'Mobile general conversations must not re-lock free accounts.');
  assert.match(mobileMessageService, /async supportContacts[\s\S]*getSupportMessageContacts\(user\)/);
  assert.ok(
    /Route path="\/student\/support" element=\{\s*<ErrorBoundary inline>\s*<SupportEntryPage \/>/.test(webApp),
    'Web support route should bypass the free-feature lock wrapper',
  );
});
