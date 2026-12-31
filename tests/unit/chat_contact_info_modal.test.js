const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..', '..');

async function loadSharedModule() {
  return import(pathToFileURL(path.join(ROOT, 'shared/students/teacherAssignedStudents.mjs')).href);
}

test('resolveStudentChatInfo strictly scopes multi-teacher student course & sessions to logged-in teacher', async () => {
  const { resolveStudentChatInfo, formatCompactContactStatus } = await loadSharedModule();

  const student = {
    _id: 'stu_nam',
    name: 'HỌC VIÊN TEST NAM',
    course: 'Powerpoint trình chiếu',
    teacherId: 'teacher_2',
    remainingSessions: 12,
    totalSessions: 12,
    completedSessions: 0,
    notes: 'Ghi chú chung',
    enrollments: [
      {
        _id: 'enr_ppt',
        courseName: 'Powerpoint trình chiếu',
        teacherId: { _id: 'teacher_2', name: 'giáo viên test 2' },
        status: 'active',
        isPrimary: true,
        totalSessions: 12,
        completedSessions: 0,
        remainingSessions: 12,
        teacherAlert: 'Lưu ý PowerPoint cho GV 2',
      },
      {
        _id: 'enr_thvp',
        courseName: 'Tin học văn phòng cơ bản',
        teacherId: { _id: 'teacher_1', name: 'GV TEST' },
        status: 'active',
        isPrimary: false,
        totalSessions: 8,
        completedSessions: 2,
        remainingSessions: 6,
        teacherAlert: 'Ôn Excel hàm VLOOKUP',
      },
    ],
  };

  // Teacher 1 MUST see ONLY Tin học văn phòng cơ bản (6 remaining sessions) and NEVER Powerpoint trình chiếu (12)
  const forTeacher1 = resolveStudentChatInfo(student, { viewerRole: 'teacher', viewerId: 'teacher_1' });
  assert.equal(forTeacher1.course, 'Tin học văn phòng cơ bản');
  assert.equal(forTeacher1.remainingSessions, 6);
  assert.equal(forTeacher1.notes, 'Ôn Excel hàm VLOOKUP');
  assert.equal(forTeacher1.scopedEnrollments.length, 1);
  assert.equal(forTeacher1.scopedEnrollments[0].courseName, 'Tin học văn phòng cơ bản');
  assert.equal(forTeacher1.hasActiveEnrollment, true);

  // Teacher 2 sees Powerpoint trình chiếu (12 remaining sessions)
  const forTeacher2 = resolveStudentChatInfo(student, { viewerRole: 'teacher', viewerId: 'teacher_2' });
  assert.equal(forTeacher2.course, 'Powerpoint trình chiếu');
  assert.equal(forTeacher2.remainingSessions, 12);
  assert.equal(forTeacher2.notes, 'Lưu ý PowerPoint cho GV 2');
  assert.equal(forTeacher2.scopedEnrollments.length, 1);

  // Unassigned teacher must never leak another teacher's course
  const forUnassigned = resolveStudentChatInfo(student, { viewerRole: 'teacher', viewerId: 'teacher_3' });
  assert.equal(forUnassigned.course, 'Chưa phân công');
  assert.equal(forUnassigned.remainingSessions, null);
  assert.deepEqual(forUnassigned.scopedEnrollments, []);
  assert.equal(forUnassigned.hasActiveEnrollment, false);

  // Compact contact status helper normalizes verbose presence labels cleanly
  assert.equal(formatCompactContactStatus('Hoạt động lần cuối lúc 12:29'), 'Lần cuối: 12:29');
  assert.equal(formatCompactContactStatus('Trực tuyến'), 'Trực tuyến');
  assert.equal(formatCompactContactStatus('Chưa có dữ liệu truy cập'), '');
});

test('resolveStudentChatInfo handles multiple active courses for one teacher + admin view', async () => {
  const { resolveStudentChatInfo } = await loadSharedModule();

  const student = {
    _id: 'stu_multi',
    name: 'Nguyễn Văn A',
    course: 'Word cơ bản',
    enrollments: [
      {
        _id: 'enr_word',
        courseName: 'Word cơ bản',
        teacherId: 't_1',
        status: 'active',
        totalSessions: 10,
        completedSessions: 5,
        remainingSessions: 5,
      },
      {
        _id: 'enr_excel',
        courseName: 'Excel nâng cao',
        teacherId: 't_1',
        status: 'active',
        totalSessions: 8,
        completedSessions: 5,
        remainingSessions: 3,
      },
      {
        _id: 'enr_done',
        courseName: 'Tin học đại cương',
        teacherId: 't_1',
        status: 'completed',
        totalSessions: 6,
        completedSessions: 6,
        remainingSessions: 0,
      },
      {
        _id: 'enr_cancel',
        courseName: 'Khóa đã hủy',
        teacherId: 't_1',
        status: 'cancelled',
        totalSessions: 10,
        completedSessions: 0,
        remainingSessions: 10,
      },
    ],
  };

  const teacherView = resolveStudentChatInfo(student, { viewerRole: 'teacher', viewerId: 't_1' });
  assert.equal(teacherView.course, 'Word cơ bản, Excel nâng cao');
  assert.equal(teacherView.remainingSessions, 8);
  // Scoped enrollments exclude cancelled so weekly scheduling only shows non-cancelled teacher courses
  assert.equal(teacherView.scopedEnrollments.length, 3);

  const adminView = resolveStudentChatInfo(student, { viewerRole: 'admin', viewerId: 'admin' });
  assert.equal(adminView.course, 'Word cơ bản, Excel nâng cao');
  assert.equal(adminView.remainingSessions, 8);
});

test('Mobile and Web Chat Contact / Student Info Modal contracts match clean redesign & course scoping', () => {
  const mobileStudentApi = fs.readFileSync(
    path.join(ROOT, 'thang-tin-hoc-mobile/src/services/studentApi.ts'),
    'utf8',
  );
  const mobileMessages = fs.readFileSync(
    path.join(ROOT, 'thang-tin-hoc-mobile/src/screens/MessageScreens.tsx'),
    'utf8',
  );
  const mobilePrivacy = fs.readFileSync(
    path.join(ROOT, 'thang-tin-hoc-mobile/src/components/CommunicationPreferencesCard.tsx'),
    'utf8',
  );
  const webInbox = fs.readFileSync(
    path.join(ROOT, 'client/src/components/Inbox.jsx'),
    'utf8',
  );
  const webPrivacy = fs.readFileSync(
    path.join(ROOT, 'client/src/components/CommunicationPreferences.jsx'),
    'utf8',
  );
  const webApi = fs.readFileSync(
    path.join(ROOT, 'client/src/services/api.js'),
    'utf8',
  );

  // Course scoping wired on Mobile
  assert.match(mobileStudentApi, /getStudentChatCard\(studentId: string, teacherId\?: string\)/);
  assert.match(mobileStudentApi, /resolveStudentChatInfo/);
  assert.match(mobileStudentApi, /courseNames/);
  assert.match(mobileStudentApi, /normalized !== 'tài khoản miễn phí'/);
  assert.match(mobileStudentApi, /rootCourse/);
  assert.match(mobileMessages, /resolvedConversationName/);
  assert.match(mobileMessages, /getStudentChatCard\(studentId,\s*(?:user\?\.id|role === 'teacher' \? user\?\.id : undefined)\)/);

  // Mobile modal slice: inspect showInfo block up to reportTarget modal
  const mobileModalStart = mobileMessages.indexOf('<Modal visible={showInfo}');
  const mobileModalEnd = mobileMessages.indexOf('<Modal visible={Boolean(reportTarget)}');
  assert.ok(mobileModalStart > -1 && mobileModalEnd > mobileModalStart);
  const mobileShowInfoSlice = mobileMessages.slice(mobileModalStart, mobileModalEnd);

  assert.doesNotMatch(mobileShowInfoSlice, /dewModalTopBar/);
  assert.doesNotMatch(mobileShowInfoSlice, /label="Đóng"/);
  assert.match(mobileShowInfoSlice, /Độ tuổi/);
  assert.match(mobileShowInfoSlice, /Khóa đã đăng ký/);
  assert.match(mobileShowInfoSlice, /Trạng thái đăng ký/);
  assert.match(mobileShowInfoSlice, /Chưa đăng ký khóa học/);
  assert.match(mobileShowInfoSlice, /Ghi chú/);
  assert.match(mobileShowInfoSlice, /Xếp lịch tuần/);
  assert.match(mobileShowInfoSlice, /variant="inline"/);
  assert.match(mobileShowInfoSlice, /Báo cáo/);
  assert.match(mobileShowInfoSlice, /Chặn/);

  // Mobile & Web inline privacy copy
  assert.match(mobilePrivacy, /Chặn cuộc gọi đến từ người này/);
  assert.match(mobilePrivacy, /Ẩn tin nhắn mới từ học viên/);
  assert.match(webPrivacy, /variant === 'inline'/);
  assert.match(webPrivacy, /Chặn cuộc gọi đến từ người này/);
  assert.match(webPrivacy, /Ẩn tin nhắn mới từ học viên/);

  // Web Inbox & API contracts
  const peerProfileDeclIdx = webInbox.indexOf('const peerProfile = useMemo(');
  const firstPeerProfileReadIdx = webInbox.indexOf('peerProfile?.');
  assert.ok(peerProfileDeclIdx > -1 && firstPeerProfileReadIdx > peerProfileDeclIdx, 'peerProfile must be declared before first read');
  assert.match(webInbox, /resolveStudentChatInfo\(/);
  assert.match(webInbox, /max-w-\[380px\].*rounded-\[28px\].*bg-white\/\[0\.98\]/);
  assert.match(webInbox, /CommunicationPreferences role=\{currentUserRole\} variant="inline"/);
  assert.match(webInbox, /Khóa đã đăng ký/);
  assert.match(webInbox, /Trạng thái đăng ký/);
  assert.match(webInbox, /Chưa đăng ký khóa học/);
  assert.match(webInbox, /Báo cáo/);
  assert.match(webInbox, /pinnedIsAiSupportMessage/);
  assert.match(webInbox, /Chặn/);
  assert.match(webApi, /getBlockedUsers:/);
  assert.match(webApi, /blockUser:/);
  assert.match(webApi, /reportViolation:/);

  // Back button contracts on Mobile & Web chat headers
  assert.match(mobileMessages, /onPress=\{returnToInbox\}/);
  assert.doesNotMatch(mobileMessages, /<Pressable onPress=\{\(\) => navigation\.goBack\(\)\} style=\{styles\.chatHeaderBack\}/);
  assert.match(mobileMessages, /Keyboard\.dismiss\(\)/);
  assert.match(mobileMessages, /navigation\.navigate\('MainTabs', \{ screen: 'Messages' \}\)/);
  assert.match(mobileMessages, /chatHeaderBack:\s*\{\s*width:\s*40,\s*height:\s*40/);
  assert.match(mobileMessages, /chatHeader:\s*\{[^}]*zIndex:\s*30/);
  const webBackIdx = webInbox.indexOf('aria-label="Quay lại danh sách"');
  assert.ok(webBackIdx > -1);
  const webBackSlice = webInbox.slice(Math.max(0, webBackIdx - 700), webBackIdx + 40);
  assert.match(webBackSlice, /type="button"/);
  assert.match(webBackSlice, /hasAutoSelected\.current = true/);
});
