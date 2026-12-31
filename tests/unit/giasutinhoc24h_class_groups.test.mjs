import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8');

test('Backend Group model and messageRoutes support GiaSuTinHoc24h class groups and options', () => {
  const groupModel = read('models/Group.js');
  assert.match(groupModel, /groupType:\s*\{[\s\S]*?'general',\s*'dewskill_class'/);
  assert.match(groupModel, /dewskillClassId:\s*\{[\s\S]*?ref:\s*'DewskillClass'/);
  assert.match(groupModel, /dewskillClassName:/);

  const routes = read('routes/messageRoutes.js');
  const optionsIdx = routes.indexOf("router.get('/dewskill-class-group-options'");
  const convParamIdx = routes.indexOf("router.get('/:conversationId'");
  assert.ok(optionsIdx > 0, 'Must expose GET /dewskill-class-group-options');
  assert.ok(optionsIdx < convParamIdx, 'GET /dewskill-class-group-options must be registered before GET /:conversationId');
  assert.match(routes, /groupType:\s*resolvedGroupType/);
  assert.match(routes, /dewskillClassId:\s*resolvedClassId/);
  assert.match(routes, /router\.delete\('\/groups\/:groupId\/members\/:memberId'/);
});

test('Web Inbox hides Nhóm theo lớp chip bar, enables Admin group creation/visibility, and syncs GiaSuTinHoc24h UI & avatars', () => {
  const inbox = read('client/src/components/Inbox.jsx');
  assert.doesNotMatch(inbox, /Kênh lớp:/);
  assert.doesNotMatch(inbox, /Nhóm theo lớp:/);
  assert.match(inbox, /Chưa có nhóm theo lớp/);
  assert.match(inbox, /Nhóm theo lớp GiaSuTinHoc24h/);
  assert.match(inbox, /getGiaSuTinHoc24hClassGroupOptions/);
  assert.match(inbox, /AI Tin Học/);
  assert.match(inbox, /Trực tuyến 24\/7/);
  assert.match(inbox, /aiSupportAPI\.open\(\)/);
  assert.match(inbox, /resolveDewInboxAvatarUrl/);
  assert.doesNotMatch(inbox, /if \(isSuperAdmin && entry\?\.isGroup\) return false;/);
  assert.doesNotMatch(inbox, /if \(isSuperAdmin && dc\.isGroup\) return;/);
  assert.match(inbox, /\{currentUserRole !== 'student' && \(/);
  assert.match(inbox, /showGroupInfo/);

  const adminTab = read('client/src/components/admin/tabs/AdminGiaSuTinHoc24hClassesTab.jsx');
  assert.match(adminTab, /GiaSuTinHoc24hClassGroupModal/);
  assert.match(adminTab, /Nhóm lớp/);

  const modal = read('client/src/components/admin/giaSuTinHoc24hClasses/GiaSuTinHoc24hClassGroupModal.jsx');
  assert.match(modal, /messagesAPI\.createGroup/);
  assert.match(modal, /groupType:\s*'dewskill_class'/);
  assert.match(modal, /messagesAPI\.addGroupMembers/);
  assert.match(modal, /messagesAPI\.removeGroupMember/);
});

test('Backend restricts GiaSuTinHoc24h 1-1 contacts to Support + assigned teachers only (no Staff or unassigned class-group teachers) and enriches live avatars', () => {
  const pairing = read('services/messagingPairing.js');
  assert.doesNotMatch(pairing, /sharesGiaSuTinHoc24hClassGroup/);
  assert.match(pairing, /function isGiaSuTinHoc24hStudentDoc/);

  const contacts = read('services/messagingContactsService.js');
  assert.doesNotMatch(contacts, /loadGiaSuTinHoc24hClassGroupPeerIds/);
  assert.match(contacts, /function isGiaSuTinHoc24hStudentDoc/);
  assert.match(contacts, /isGiaSuTinHoc24hStudent\s*\|\|\s*!studentBranchId\s*\?\s*Promise\.resolve\(\[\]\)/);

  const identity = read('services/messagingIdentity.js');
  assert.match(identity, /async function enrichGroupDocuments/);
  assert.match(identity, /loadRootAdminProfileSafe/);

  const routes = read('routes/messageRoutes.js');
  assert.match(routes, /enrichGroupDocuments/);
  assert.match(routes, /CONTACT_LIST_UPDATED/);

  const authRoutes = read('routes/authRoutes.js');
  assert.match(authRoutes, /io\.emit\('CONTACT_LIST_UPDATED'/);

  const server = read('server.js');
  assert.match(server, /avatars/);
  assert.match(server, /Cross-Origin-Resource-Policy/);
});

test('Mobile App hides NHÓM THEO LỚP chip bar, syncs group/member avatars, and renders member names in group chat', () => {
  const mobileScreen = read('thang-tin-hoc-mobile/src/screens/MessageScreens.tsx');
  assert.doesNotMatch(mobileScreen, /NHÓM THEO LỚP:/);
  assert.match(mobileScreen, /Nhóm theo lớp GiaSuTinHoc24h/);
  assert.match(mobileScreen, /getGiaSuTinHoc24hClassGroupOptions/);
  assert.match(mobileScreen, /groupHeaderAvatar/);
  assert.match(mobileScreen, /groupSenderHeader/);
  assert.match(mobileScreen, /groupSenderName/);
  assert.match(mobileScreen, /groupSenderRoleBadge/);
  assert.match(mobileScreen, /hasCustomAvatarUri/);

  const avatars = read('thang-tin-hoc-mobile/src/utils/contactAvatars.ts');
  assert.match(avatars, /resolveMobilePublicUrl/);
  assert.match(avatars, /getMobileImageSource/);
  assert.match(avatars, /export function hasCustomAvatarUri/);

  const mobileApi = read('thang-tin-hoc-mobile/src/services/messageApi.ts');
  assert.match(mobileApi, /\/messages\/dewskill-class-group-options/);
  assert.match(mobileApi, /groupType:\s*isClassGroup \? 'dewskill_class'/);
  assert.match(mobileApi, /\/messages\/hidden/);
  assert.match(mobileApi, /export async function hideMessageConversation/);
  assert.match(mobileApi, /\/messages\/hide\//);
  assert.match(mobileApi, /avatarUri:\s*avatarUri\(group\.avatar\)/);

  // Conversation options popup mirrors Web App (Pin + Hide) and dismisses on outside tap via Modal
  assert.match(mobileScreen, /convOptionsModalCard/);
  assert.match(mobileScreen, /Ẩn trò chuyện/);
  assert.match(mobileScreen, /handleHideConversation/);
  assert.match(mobileScreen, /setOptionsMenuTarget\(null\)/);
  assert.match(mobileScreen, /EyeOff/);
});

test('Both Center and Free students see pinned AI Tin Học row and hide Cuộc gọi nhỡ filter chip on Web & Mobile', () => {
  const inbox = read('client/src/components/Inbox.jsx');
  const mobileScreen = read('thang-tin-hoc-mobile/src/screens/MessageScreens.tsx');

  assert.match(inbox, /\(isDewInbox \|\| currentUserRole === 'student'\)/);
  assert.doesNotMatch(inbox, /label:\s*'Cuộc gọi nhỡ'/);

  assert.match(mobileScreen, /\(isDewStudent \|\| user\?\.role === 'student'\)/);
  assert.doesNotMatch(mobileScreen, /label:\s*'Cuộc gọi nhỡ'/);
});
