'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');

function read(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('student profile update preserves primary phone when student edits zalo', () => {
  const src = read('routes/studentRoutes.js');
  assert.equal(
    src.includes("if (safeBody.phone === undefined && (!current.phone || req.user.role === 'student'))"),
    false,
  );
  assert.ok(src.includes('if (safeBody.phone === undefined && !current.phone)'));
});

test('schedule detail endpoint selects attendance confirmation & preview fields', () => {
  const src = read('routes/scheduleRoutes.js');
  for (const field of [
    'teacherName',
    'studentConfirmStatus',
    'studentDisputeReason',
    'adminRejectReason',
    'sessionOrdinalPreview',
    'sessionTotalPreview',
  ]) {
    assert.ok(src.includes(field), `scheduleRoutes missing ${field}`);
  }
});

test('MilestoneEvaluationModal and StudentEvaluationView use active enrollment teacher', () => {
  const dashSrc = read('client/src/components/StudentDashboard.jsx');
  assert.ok(dashSrc.includes('teacherId={viewStudent?.teacherId || studentData.teacherId}'));
  assert.ok(dashSrc.includes('teacherName={viewStudent?.teacher || studentData.teacher}'));
  assert.ok(dashSrc.includes('courseName={viewStudent?.course || studentData.course}'));

  const evalSrc = read('client/src/components/student/StudentEvaluationView.jsx');
  assert.ok(evalSrc.includes("useState(() => String(studentData?.teacherId || ''))"));
  assert.ok(evalSrc.includes('if (tid) setSelectedRateTeacherId(tid);'));
});

test('StudentTrainingLMS assignments use ID keys and authenticated downloads', () => {
  const src = read('client/src/components/StudentTrainingLMS.jsx');
  assert.ok(src.includes('const getAssignKey = (a, idx) => String(a?._id || a?.id || idx);'));
  assert.equal(src.includes('<a href={a.fileUrl || \'#\'}'), false);
  assert.ok(src.includes('await downloadMediaFile(a.fileUrl, a.fileOriginalName || a.title);'));
});

test('StudentWeeklyScheduleGrid stacks multiple sessions per day cleanly', () => {
  const src = read('client/src/components/student/StudentWeeklyScheduleGrid.jsx');
  assert.ok(src.includes('if (!map[key]) map[key] = [];'));
  assert.ok(src.includes('daySessions.map((sch, idx) =>'));
});

test('AppSidebar keeps assignment hash active under materials-files nav item', () => {
  const src = read('client/src/components/AppSidebar.jsx');
  const matches = src.match(/altHashes:\s*\['materials-software',\s*'materials-assignments'\]/g) || [];
  assert.equal(matches.length, 2);
});

test('LessonPracticeCatalogPage guards Non-MCQ reset, keeps live progress, and handles ?practice/watch=stage', () => {
  const src = read('client/src/components/student/lessonPractice/LessonPracticeCatalogPage.jsx');
  assert.ok(src.includes('}, [question?.id]);'));
  assert.equal(src.includes('}, [question]);'), false);
  assert.ok(src.includes('status: unit.status ?? detailUnit.status'));
  assert.ok(src.includes("searchParams.get('practice') === 'stage'"));
  assert.ok(src.includes("searchParams.get('watch') === 'stage'"));
});

test('ShareAchievementModal overlays ExamOverlay and ScoreModal passes catalog', () => {
  const shareSrc = read('client/src/components/student/ShareAchievementModal.jsx');
  assert.ok(shareSrc.includes('z-[100050]'));

  const examSrc = read('client/src/components/StudentExamRoom.jsx');
  assert.ok(examSrc.includes('const ScoreModal = ({ subjects, onClose, inline = false, examSubjectsCatalog = [] })'));
  assert.ok(examSrc.includes('getExamSubjectMeta(s.id, examSubjectsCatalog)'));
  assert.ok(examSrc.includes('<ScoreModal subjects={subjects} examSubjectsCatalog={examSubjectsCatalog} inline />'));
});

test('CertPrepMatching and CertPrepTrueFalseGrid highlight wrong answers in red', () => {
  const matchSrc = read('client/src/components/student/certPrep/CertPrepMatching.jsx');
  assert.ok(matchSrc.includes("'border-red-500/40 bg-red-500/15'"));
  assert.equal((matchSrc.match(/emerald-500\/15/g) || []).length, 1);

  const tfSrc = read('client/src/components/student/certPrep/CertPrepTrueFalseGrid.jsx');
  assert.ok(tfSrc.includes("'bg-red-500/15'"));
  assert.equal((tfSrc.match(/emerald-500\/15/g) || []).length, 1);
});

test('Notification routing preserves all student SPA pages and navigates non-self student paths', () => {
  const notifSrc = read('client/src/components/NotificationCenterPage.jsx');
  const layoutSrc = read('client/src/components/DashboardLayout.jsx');
  for (const p of ['/student/daily-practice', '/student/cert-prep', '/student/courses', '/student/feed', '/student/news']) {
    assert.ok(notifSrc.includes(`'${p}'`), `NotificationCenterPage missing ${p}`);
    assert.ok(layoutSrc.includes(`'${p}'`), `DashboardLayout missing ${p}`);
  }
  assert.ok(notifSrc.includes("(role === 'student' || !n.payload?.kind)"));
});

test('FloatingMessenger uses localStorage for AI initial prompt and gates image quota label on AI chats', () => {
  const src = read('client/src/components/FloatingMessenger.jsx');
  assert.ok(src.includes('localStorage.setItem(`${FM_DRAFT_KEY_PREFIX}_${encodeURIComponent(meId)}_${encodeURIComponent(cid)}`, initialPrompt)'));
  assert.ok(src.includes('aiImageLimited && Number.isFinite(aiImageLeft)'));
});
