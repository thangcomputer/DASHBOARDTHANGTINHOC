'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const { resolveDiskPath } = require('../../utils/messageFileRetention');
const {
  PRODUCT_ROLES,
  isPairStructurallyAllowed,
} = require('../../services/messagingPairing');
const { canSendStructurally } = require('../../services/messagingPolicy');
const { studentMatchesTeacher } = require('../../services/enrollmentService');

describe('Messaging security hardening & business rules', () => {
  it('F-01: resolveDiskPath strictly blocks path traversal and non-messages paths', () => {
    const valid = resolveDiskPath('/uploads/messages/photo-123.png');
    assert.ok(valid && valid.endsWith(`${path.sep}uploads${path.sep}messages${path.sep}photo-123.png`));

    assert.equal(resolveDiskPath('/uploads/messages/../../.env'), null);
    assert.equal(resolveDiskPath('/uploads/messages/..\\..\\.env'), null);
    assert.equal(resolveDiskPath('/uploads/messages/%2e%2e/secret.txt'), null);
    assert.equal(resolveDiskPath('/uploads/messages/sub/file.png'), null);
    assert.equal(resolveDiskPath('/uploads/avatars/avatar.png'), null);
    assert.equal(resolveDiskPath('/etc/passwd'), null);
    assert.equal(resolveDiskPath(''), null);
  });

  it('SUPER_ADMIN ↔ STAFF strictly blocked in both directions; SUPER_ADMIN ↔ HIGH_ADMIN stays allowed', () => {
    const superActor = { id: 'admin', role: 'admin', adminRole: 'SUPER_ADMIN', productRole: PRODUCT_ROLES.SUPER_ADMIN };
    const highActor = { id: '507f1f77bcf86cd799439011', role: 'admin', adminRole: 'HIGH_ADMIN', productRole: PRODUCT_ROLES.HIGH_ADMIN };
    const staffActor = { id: '507f1f77bcf86cd799439012', role: 'staff', adminRole: 'STAFF', productRole: PRODUCT_ROLES.STAFF, branchId: '507f1f77bcf86cd799439099' };

    assert.equal(isPairStructurallyAllowed(PRODUCT_ROLES.SUPER_ADMIN, PRODUCT_ROLES.STAFF), false);
    assert.equal(isPairStructurallyAllowed(PRODUCT_ROLES.STAFF, PRODUCT_ROLES.SUPER_ADMIN), false);
    assert.equal(canSendStructurally(superActor, staffActor).allowed, false);
    assert.equal(canSendStructurally(staffActor, superActor).allowed, false);

    assert.equal(isPairStructurallyAllowed(PRODUCT_ROLES.SUPER_ADMIN, PRODUCT_ROLES.HIGH_ADMIN), true);
    assert.equal(isPairStructurallyAllowed(PRODUCT_ROLES.HIGH_ADMIN, PRODUCT_ROLES.SUPER_ADMIN), true);
    assert.equal(canSendStructurally(superActor, highActor).allowed, true);
    assert.equal(canSendStructurally(highActor, superActor).allowed, true);
  });

  it('Assignment/Refund lifecycle: studentMatchesTeacher denies cancelled/refunded enrollments even with stale student.teacherId', () => {
    const teacherId = '507f1f77bcf86cd799439021';
    const studentWithRefundedOnly = {
      _id: '507f1f77bcf86cd799439031',
      teacherId,
      enrollments: [
        { _id: 'e1', teacherId, status: 'refunded', courseName: 'Excel' },
        { _id: 'e2', teacherId, status: 'cancelled', courseName: 'Word' },
      ],
    };
    assert.equal(studentMatchesTeacher(studentWithRefundedOnly, teacherId), false);

    const studentWithActive = {
      _id: '507f1f77bcf86cd799439032',
      teacherId: '507f1f77bcf86cd799439099',
      enrollments: [
        { _id: 'e1', teacherId: '507f1f77bcf86cd799439099', status: 'cancelled', courseName: 'Old' },
        { _id: 'e2', teacherId, status: 'active', courseName: 'New' },
      ],
    };
    assert.equal(studentMatchesTeacher(studentWithActive, teacherId), true);
  });

  it('Backend HTTP & route hardening contracts', () => {
    const messageRoutes = read('routes/messageRoutes.js');
    assert.ok(messageRoutes.includes('isSuperStaffForbiddenPair'));
    assert.ok(messageRoutes.includes('readOnlyMeta.forbiddenSuperStaff'));
    assert.ok(messageRoutes.includes('resolveDirectSendPermission'));
    assert.ok(messageRoutes.includes('hasGiaSuTinHoc24hGroupManagePermission'));
    assert.ok(messageRoutes.includes('socketsLeave(`group_${'));
    assert.ok(messageRoutes.includes('readOnly: perm.readOnly'));
    assert.ok(messageRoutes.includes('readOnly: readOnlyMeta.readOnly'));
    assert.ok(messageRoutes.includes('senderBranchCode: { $in: [\'\', null] }'));

    const dms = read('services/directMessageService.js');
    assert.ok(dms.includes('resolveBranchCode'));
    assert.ok(dms.includes("require('../models/Branch')"));

    const fileRoutes = read('routes/fileRoutes.js');
    assert.ok(fileRoutes.includes('validateUploadedFileMagic'));

    const uploadsAuth = read('middleware/uploadsAuth.js');
    assert.ok(uploadsAuth.includes('canAccessDirectConversation'));
    assert.ok(uploadsAuth.includes('no-store'));

    const aiSupportRoutes = read('routes/aiSupportRoutes.js');
    assert.ok(aiSupportRoutes.includes('system_ai_support'));

    const aiSupportService = read('services/aiSupportService.js');
    assert.ok(aiSupportService.includes('WAITING_FOR_SUPPORT'));
  });

  it('Socket.IO, auth & revocation hardening contracts', () => {
    const socketAuth = read('middleware/socketAuth.js');
    assert.ok(socketAuth.includes('if (!dbUser) return false'));
    assert.ok(socketAuth.includes('fetchLiveSocketUser'));

    const server = read('server.js');
    assert.ok(server.includes('ALL_SUPER_ADMIN'));
    assert.ok(server.includes('presence_none'));

    const staffRoutes = read('routes/staffRoutes.js');
    assert.ok(staffRoutes.includes('disconnectSockets(true)'));

    const studentRoutes = read('routes/studentRoutes.js');
    assert.ok(studentRoutes.includes('disconnectSockets(true)'));
  });

  it('Web & Mobile read-only composer hiding (for both student & teacher) + cross-account cleanup', () => {
    const inbox = read('client/src/components/Inbox.jsx');
    assert.ok(inbox.includes('const conversationReadOnly = Boolean(superAdminReadOnly || assignmentReadOnly);'));
    assert.ok(inbox.includes('if (conversationReadOnly) return false;'));
    assert.ok(inbox.includes('{conversationReadOnly ? ('));
    assert.ok(inbox.includes('deleteChatGroup(groupToDelete)'));
    assert.ok(inbox.includes('res?.success === true'));

    const fm = read('client/src/components/FloatingMessenger.jsx');
    assert.ok(fm.includes('openWindowAssignmentReadOnly'));
    assert.ok(fm.includes('readOnly={openWindowIsReadOnly}'));
    assert.ok(fm.includes('{readOnly ? ('));

    const app = read('client/src/App.jsx');
    assert.ok(app.includes("session?.role === 'admin' || session?.role === 'staff'"));
    assert.ok(app.includes('clearMessagingClientState()'));

    const socketCtx = read('client/src/context/SocketContext.jsx');
    assert.ok(socketCtx.includes('setNotifications([])'));

    const fmCtx = read('client/src/context/FloatingMessengerContext.jsx');
    assert.ok(fmCtx.includes('prevUserIdRef'));

    const mobileScreens = read('thang-tin-hoc-mobile/src/screens/MessageScreens.tsx');
    assert.ok(mobileScreens.includes('export function clearConversationDrafts()'));
    assert.ok(mobileScreens.includes('const conversationReadOnly = superAdminReadOnly || threadReadOnly;'));
    assert.ok(mobileScreens.includes('conversationReadOnly ? ('));
    assert.ok(mobileScreens.includes('if (conversationReadOnly) return;'));

    const mobileApi = read('thang-tin-hoc-mobile/src/services/messageApi.ts');
    assert.ok(mobileApi.includes('historicalReadOnlyConversations'));
    assert.ok(mobileApi.includes('export async function getMessageThreadPage'));

    const mobileAuth = read('thang-tin-hoc-mobile/src/app/AuthContext.tsx');
    assert.ok(mobileAuth.includes('clearConversationDrafts()'));
    assert.ok(mobileAuth.includes('disconnectSocket()'));
  });
});
