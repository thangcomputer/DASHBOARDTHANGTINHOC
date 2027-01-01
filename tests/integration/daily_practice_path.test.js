'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');

const ROOT = path.join(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const pathService = require('../../services/dailyPracticePathService');

const TEST_DB = process.env.TEST_DATABASE_URI || '';
const dbSkip = /test/i.test(TEST_DB) ? false : 'TEST_DATABASE_URI (test DB) chưa cấu hình';

test('computeUnits: chặng sau mở khi chặng trước xong (sequential); bước sau mở khi bước trước xong', () => {
  const units = [
    { id: 'a', title: 'A', lockMode: 'sequential' },
    { id: 'b', title: 'B', lockMode: 'sequential' },
    { id: 'c', title: 'C', lockMode: 'sequential' },
  ];
  let computed = pathService.computeUnits(units, new Map());
  assert.deepEqual(computed.map((u) => u.state), ['active', 'locked', 'locked']);
  assert.equal(computed[0].pathNodes[0].kind, 'study');
  assert.equal(computed[0].pathNodes[0].state, 'completed', 'Học bài trống bài → bỏ qua');
  const firstQuiz = computed[0].pathNodes.find((node) => node.kind === 'quiz');
  assert.deepEqual(firstQuiz.levels.map((s) => s.state), ['active', 'locked', 'locked']);
  assert.equal(computed[1].canTestOut, false);

  computed = pathService.computeUnits(units, new Map([
    ['a', { completedSteps: ['learn', 'practice', 'challenge'], completedAt: new Date() }],
    ['b', { completedSteps: ['practice-1:learn'] }],
  ]));
  assert.deepEqual(computed.map((u) => u.state), ['completed', 'active', 'locked']);
  const bPractice = computed[1].pathNodes.find((node) => node.key === 'practice-1');
  assert.deepEqual(bPractice.levels.map((s) => s.state), ['completed', 'active', 'locked']);
  assert.equal(computed[0].canTestOut, false);
  assert.equal(firstQuiz.levels.find((s) => s.key === 'challenge').passPercent, 60);
});

test('computeUnits: mặc định khóa theo trình tự (sequential), hỗ trợ Admin chuyển sang mở sẵn (unlocked) hoặc khóa bài (locked)', () => {
  const defaultUnits = [{ id: 'u1', title: 'Chặng 1' }, { id: 'u2', title: 'Chặng 2' }, { id: 'u3', title: 'Chặng 3' }];
  const paidDefault = pathService.computeUnits(defaultUnits, new Map(), { hasFullPathAccess: true });
  assert.deepEqual(paidDefault.map((u) => u.state), ['active', 'locked', 'locked']);
  assert.deepEqual(paidDefault.map((u) => u.requiresSubscription), [false, false, false]);
  assert.deepEqual(paidDefault.map((u) => u.adminLocked), [false, false, false]);

  const unlockedUnits = defaultUnits.map((u) => ({ ...u, lockMode: 'unlocked' }));
  const paidUnlocked = pathService.computeUnits(unlockedUnits, new Map(), { hasFullPathAccess: true });
  assert.deepEqual(paidUnlocked.map((u) => u.state), ['active', 'active', 'active']);
  assert.deepEqual(paidUnlocked.map((u) => u.requiresSubscription), [false, false, false]);

  // Tài khoản miễn phí chưa mua gói/khóa vẫn bị khóa từ Bài 2 trở đi dù lockMode='unlocked'
  const freeDefault = pathService.computeUnits(unlockedUnits, new Map(), { hasFullPathAccess: false });
  assert.deepEqual(freeDefault.map((u) => u.state), ['active', 'locked', 'locked']);
  assert.deepEqual(freeDefault.map((u) => u.requiresSubscription), [false, true, true]);

  // Admin khóa cả chủ đề -> khóa mọi bài, kể cả khi đã mua khóa (không đòi mua gói)
  const adminTopicLocked = pathService.computeUnits(unlockedUnits, new Map(), { hasFullPathAccess: true, topicAdminLocked: true });
  assert.deepEqual(adminTopicLocked.map((u) => u.state), ['locked', 'locked', 'locked']);
  assert.deepEqual(adminTopicLocked.map((u) => u.adminLocked), [true, true, true]);
  assert.deepEqual(adminTopicLocked.map((u) => u.requiresSubscription), [false, false, false]);

  // Admin cấu hình kết hợp: Chặng 1 mở, Chặng 2 theo lộ trình, Chặng 3 Admin khóa
  const adminMixed = [
    { id: 'u1', title: 'Chặng 1', lockMode: 'unlocked' },
    { id: 'u2', title: 'Chặng 2', lockMode: 'sequential' },
    { id: 'u3', title: 'Chặng 3', lockMode: 'locked' },
  ];
  const beforeU1Done = pathService.computeUnits(adminMixed, new Map(), { hasFullPathAccess: true });
  assert.deepEqual(beforeU1Done.map((u) => u.state), ['active', 'locked', 'locked']);
  assert.equal(beforeU1Done[1].adminLocked, false);
  assert.equal(beforeU1Done[2].adminLocked, true);

  const afterU1Done = pathService.computeUnits(adminMixed, new Map([
    ['u1', { completedSteps: ['learn', 'practice', 'challenge'], completedAt: new Date() }],
  ]), { hasFullPathAccess: true });
  assert.deepEqual(afterU1Done.map((u) => u.state), ['completed', 'active', 'locked']);
  assert.equal(afterU1Done[2].adminLocked, true);

  // Kiểm tra trạng thái nhãn Web & Mobile dùng 'Chưa học', 'Đã khóa', 'Chưa mở', 'Cần đăng ký gói'
  const webHeader = read('client/src/components/student/dailyPractice/PathUnitStageHeader.jsx');
  const mobileScreen = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');
  assert.ok(webHeader.includes("'Chưa học'") && webHeader.includes("'Đã khóa'"));
  assert.ok(mobileScreen.includes("'Chưa học'") && mobileScreen.includes("'Đã khóa'"));
  const adminTab = read('client/src/components/admin/tabs/AdminDailyPracticeTab.jsx');
  assert.ok(adminTab.includes('dp-unit-lock-mode') && adminTab.includes('Theo lộ trình') && adminTab.includes('Khóa bài'));
  const pathSvc = read('services/dailyPracticePathService.js');
  assert.ok(!pathSvc.includes('unlocksAllTopics'), 'Mỗi khóa chỉ mở các chủ đề được gắn với khóa đó');
});

test('Chủ đề mặc định tuần tự chờ chủ đề trước hoàn thành; hỗ trợ open/locked và bài học có chế độ mở riêng', () => {
  const DailyPracticeTopic = require('../../models/DailyPracticeTopic');
  const DailyPracticeUnit = require('../../models/DailyPracticeUnit');
  const topicUnlockMode = DailyPracticeTopic.schema.path('unlockMode');
  assert.equal(topicUnlockMode.defaultValue, 'sequential');
  assert.deepEqual(topicUnlockMode.enumValues, ['sequential', 'open', 'locked']);
  const unitLockMode = DailyPracticeUnit.schema.path('lockMode');
  assert.equal(unitLockMode.defaultValue, 'sequential');
  assert.deepEqual(unitLockMode.enumValues, ['sequential', 'unlocked', 'locked']);

  assert.equal(pathService.isTopicSequentiallyLocked({ unlockMode: 'sequential' }, false, false), false);
  assert.equal(pathService.isTopicSequentiallyLocked({ unlockMode: 'sequential' }, true, false), true);
  assert.equal(pathService.isTopicSequentiallyLocked({ unlockMode: 'sequential' }, true, true), false);
  assert.equal(pathService.isTopicSequentiallyLocked({ unlockMode: 'open' }, true, false), false);
  assert.equal(pathService.isTopicSequentiallyLocked({ unlockMode: 'locked' }, true, false), false);

  const blocked = pathService.computeUnits(
    [{ id: 'lesson-2', title: 'Bài 2', lockMode: 'unlocked' }],
    new Map(),
    { requiresPreviousTopic: true, previousTopicName: 'Chủ đề 1' },
  );
  assert.equal(blocked[0].state, 'locked');
  assert.equal(blocked[0].requiresPreviousTopic, true);
  assert.equal(blocked[0].previousTopicName, 'Chủ đề 1');
  assert.equal(blocked[0].requiresSubscription, false);

  const adminTab = read('client/src/components/admin/tabs/AdminDailyPracticeTab.jsx');
  assert.ok(adminTab.includes('dp-topic-unlock-mode'), 'Admin can set topic-level open/sequential mode');
  assert.ok(adminTab.includes('dp-unit-lock-mode'), 'Admin keeps per-lesson unlock modes');
  const pathServiceSource = read('services/dailyPracticePathService.js');
  assert.ok(pathServiceSource.includes('topics.slice(0, topicIndex + 1)'), 'Direct lesson actions evaluate preceding topics');
});

test('unitInput supports allowPartial lockMode patch on update without requiring title or wiping fields', async () => {
  const patch = await pathService.unitInput({ lockMode: 'unlocked' }, { allowPartial: true });
  assert.deepEqual(patch, { lockMode: 'unlocked' });

  await assert.rejects(
    () => pathService.unitInput({ lockMode: 'unlocked' }),
    /Tên chặng không được để trống/,
  );
  await assert.rejects(
    () => pathService.unitInput({ title: '  ' }, { allowPartial: true }),
    /Tên chặng không được để trống/,
  );
});

test('quyền kiểm tra vượt lấy theo trạng thái gói đang hiệu lực, không theo cờ freePortal', () => {
  const now = new Date('2026-11-08T00:00:00.000Z');
  const paidStudent = {
    freePortal: true,
    subscription: {
      plan: '3m',
      activatedAt: new Date('2026-10-01T00:00:00.000Z'),
      expiresAt: new Date('2027-02-08T00:00:00.000Z'),
    },
  };
  assert.equal(pathService.hasTestOutAccess(paidStudent, now), true);
  assert.equal(pathService.hasTestOutAccess({
    freePortal: true,
    subscription: { plan: '3m', expiresAt: new Date('2026-11-07T00:00:00.000Z') },
  }, now), false);

  const pathView = read('client/src/components/student/dailyPractice/PathView.jsx');
  assert.ok(pathView.includes('canTestOut={Boolean(current?.canTestOut ?? path?.canTestOut)}'));
  assert.ok(pathView.includes('onClick={onUpgrade}'));
  assert.ok(!pathView.includes('isFreePortalAccount'));

  const practicePage = read('client/src/components/student/dailyPractice/DailyPracticePage.jsx');
  assert.ok(practicePage.includes('testOutLocked={stakeConfirm.testOut && !isTestOutUnlocked(path, stakeConfirm.pick?.unitId)}'));
  assert.ok(!practicePage.includes('isFreePortal={isFreePortalAccount()}'));
});

test('lộ trình trên DB: tự tạo chặng Tổng hợp, mở khóa tuần tự, kiểm tra vượt chặng đã tắt', { skip: dbSkip }, async () => {
  const service = require('../../services/dailyPracticeService');
  const Student = require('../../models/Student');
  const DailyPracticeTopic = require('../../models/DailyPracticeTopic');
  const DailyPracticeUnit = require('../../models/DailyPracticeUnit');
  const DailyPracticeQuestion = require('../../models/DailyPracticeQuestion');
  const DailyPracticeSession = require('../../models/DailyPracticeSession');
  const DailyPracticeProfile = require('../../models/DailyPracticeProfile');
  const DailyPracticePathProgress = require('../../models/DailyPracticePathProgress');
  const LessonSubject = require('../../models/LessonSubject');
  const LessonUnit = require('../../models/LessonUnit');
  let lessonSubject = null;

  await mongoose.connect(TEST_DB);
  const studentId = new mongoose.Types.ObjectId();
  const otherStudentId = new mongoose.Types.ObjectId();
  const topicIds = [];
  const mcq = (difficulty, i, extra = {}) => ({
    type: 'mcq', difficulty, prompt: `${difficulty} câu ${i}`, options: ['Đúng', 'Sai 1', 'Sai 2'], correctIndex: 0, ...extra,
  });
  const playAll = async (sid, session, correctCount) => {
    for (const [index, question] of session.questions.entries()) {
      await service.answerQuestion(sid, session.id, { questionId: question.id, answer: { index: index < correctCount ? 0 : 1 } });
    }
    return service.finishSession(sid, session.id);
  };
  try {
    await Student.collection.insertMany([
      {
        _id: studentId,
        name: 'HV Lộ trình',
        accountType: 'dewskill',
        freePortal: true,
        subscription: {
          plan: '3m',
          activatedAt: new Date(Date.now() - 86400000),
          expiresAt: new Date(Date.now() + 30 * 86400000),
        },
      },
      {
        _id: otherStudentId,
        name: 'HV Vượt',
        accountType: 'dewskill',
        freePortal: true,
        subscription: {
          plan: '3m',
          activatedAt: new Date(Date.now() - 86400000),
          expiresAt: new Date(Date.now() + 30 * 86400000),
        },
      },
    ]);
    const topic = await service.createTopic({ name: `Lộ trình ${Date.now()}` });
    topicIds.push(topic.id);
    const otherTopic = await service.createTopic({ name: `Khác ${Date.now()}` });
    topicIds.push(otherTopic.id);
    await DailyPracticeQuestion.insertMany(['easy', 'medium', 'hard'].flatMap((difficulty) => (
      [1, 2, 3, 4].map((i) => ({ ...mcq(difficulty, i), topicId: topic.id, status: 'published' }))
    )));

    // Chủ đề chưa có chặng → tự gom câu cũ vào chặng "Tổng hợp".
    const listed = await pathService.listUnits(topic.id);
    assert.equal(listed.units.length, 1);
    assert.equal(listed.units[0].title, 'Tổng hợp');
    assert.equal(listed.units[0].counts.total, 12);
    assert.equal(listed.unassigned, 0);
    await pathService.listUnits(topic.id);
    assert.equal(await DailyPracticeUnit.countDocuments({ topicId: topic.id }), 1, 'không tạo trùng chặng tự động');
    const unit1 = listed.units[0];

    await assert.rejects(
      pathService.createUnit(topic.id, { title: 'Sai link', videos: [{ title: 'Video', url: 'javascript:alert(1)' }] }),
      { status: 400 },
      'chỉ nhận link video http(s)',
    );
    const unit2 = await pathService.createUnit(topic.id, {
      title: 'Chặng 2',
      lockMode: 'sequential',
      videos: [{ title: 'Giới thiệu chặng 2', url: 'https://youtu.be/dQw4w9WgXcQ' }],
    });
    assert.equal(unit2.sortOrder, 2);
    assert.equal(unit2.videos.length, 1);
    const unit2VideoId = unit2.videos[0].id;
    const openedUnit = await pathService.updateUnit(unit2.id, { lockMode: 'unlocked' });
    assert.equal(openedUnit.lockMode, 'unlocked');
    assert.equal(openedUnit.title, unit2.title, 'cập nhật riêng chế độ mở giữ nguyên tên chặng');
    const sequentialUnit = await pathService.updateUnit(unit2.id, { lockMode: 'sequential' });
    assert.equal(sequentialUnit.lockMode, 'sequential');
    const renamed = await pathService.updateUnit(unit2.id, {
      title: 'Chặng 2',
      videos: [{ id: unit2VideoId, title: 'Giới thiệu (mới)', url: 'https://youtu.be/dQw4w9WgXcQ' }, { title: 'Video thêm', url: 'https://example.com/a.mp4' }],
    });
    assert.equal(renamed.videos[0].id, unit2VideoId, 'sửa video giữ nguyên id để không mất trạng thái đã xem');
    assert.equal(renamed.videos.length, 2);
    await assert.rejects(
      pathService.markVideoWatched(studentId, { unitId: unit2.id, videoId: unit2VideoId }),
      { status: 403 },
      'chặng còn khóa thì chưa ghi đã xem',
    );
    for (const i of [1, 2, 3, 4, 5]) {
      await service.createQuestion({ ...mcq(i <= 2 ? 'easy' : 'hard', i), topicId: topic.id, unitId: unit2.id }, null);
    }
    const otherUnit = await pathService.createUnit(otherTopic.id, { title: 'Lạ' });
    await assert.rejects(
      service.createQuestion({ ...mcq('easy', 9), topicId: topic.id, unitId: otherUnit.id }, null),
      { status: 400 },
      'không gắn câu vào chặng của chủ đề khác',
    );
    const filtered = await service.listQuestions({ topicId: topic.id, unitId: unit2.id });
    assert.equal(filtered.length, 5);
    assert.ok(filtered.every((q) => q.unitId === unit2.id));

    let myPath = (await pathService.getPath(studentId)).topics.find((t) => t.topic.id === topic.id);
    assert.deepEqual(myPath.units.map((u) => u.state), ['active', 'locked']);
    assert.equal(myPath.units[0].pathNodes[0].kind, 'study');
    assert.deepEqual(myPath.next, {
      unitId: unit1.id,
      unitTitle: 'Tổng hợp',
      nodeKey: 'practice-1',
      nodeLabel: 'Luyện tập',
      step: 'learn',
      stepLabel: 'Dễ',
      kind: 'quiz',
    });

    await assert.rejects(
      service.startSession(studentId, { mode: 'path', unitId: unit1.id, step: 'practice', nodeKey: 'practice-1' }),
      { status: 403 },
      'bước chưa mở thì không vào được',
    );

    await Promise.all([service.getProfile(studentId), service.getProfile(otherStudentId)]);
    await DailyPracticeProfile.updateMany(
      { studentId: { $in: [studentId, otherStudentId] } },
      { $inc: { purchasedXp: 500, xpTotal: 500 } },
    );

    // Luyện tập: đúng 2/4 (<60%) → chưa qua; đúng hết → qua, mở nấc Vừa.
    let session = await service.startSession(studentId, { mode: 'path', unitId: unit1.id, step: 'learn', nodeKey: 'practice-1' });
    assert.equal(session.path.step, 'learn');
    assert.equal(session.total, 10);
    assert.ok(session.questions.slice(0, 4).every((q) => q.difficulty === 'easy'), 'bước Dễ lấy câu dễ trước, thiếu thì bù câu khác của chặng');
    let result = await playAll(studentId, session, 2);
    assert.equal(result.path.passed, false);
    assert.equal(result.path.passPercent, 60);
    assert.equal(result.maxCombo, 2, 'combo = số câu đúng liên tiếp dài nhất');
    assert.ok(result.durationSeconds >= 1);
    assert.equal(result.firstToday, true, 'lượt đầu trong ngày → màn nhiệm vụ hằng ngày');
    assert.equal(result.week.length, 7);
    assert.deepEqual(result.week.map((d) => d.label), ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']);
    assert.ok(result.week.some((d) => d.today && d.played));
    session = await service.startSession(studentId, { mode: 'path', unitId: unit1.id, step: 'learn', nodeKey: 'practice-1' });
    result = await playAll(studentId, session, session.questions.length);
    assert.equal(result.firstToday, false);
    assert.equal(result.maxCombo, session.questions.length);
    assert.equal(result.path.passed, true);
    assert.deepEqual(result.path.next, {
      unitId: unit1.id,
      unitTitle: 'Tổng hợp',
      nodeKey: 'practice-1',
      nodeLabel: 'Luyện tập',
      step: 'practice',
      stepLabel: 'Vừa',
      kind: 'quiz',
    });
    assert.equal(result.gainedXp, 50, 'đạt lượt có cược: 10 câu đúng +50 XP');

    const quizNodes = ['practice-1', 'challenge', 'practice-2', 'complete'];
    for (const nodeKey of quizNodes) {
      for (const step of ['learn', 'practice', 'challenge']) {
        if (nodeKey === 'practice-1' && step === 'learn') continue;
        session = await service.startSession(studentId, { mode: 'path', unitId: unit1.id, step, nodeKey });
        result = await playAll(studentId, session, session.questions.length);
        assert.equal(result.path.passed, true);
      }
    }
    assert.equal(result.path.unitCompleted, true);
    assert.equal(result.path.unlockedUnit.id, unit2.id, 'qua chặng 1 mở chặng 2');

    myPath = (await pathService.getPath(studentId)).topics.find((t) => t.topic.id === topic.id);
    assert.deepEqual(myPath.units.map((u) => u.state), ['completed', 'active']);
    assert.equal(myPath.completedUnits, 1);
    assert.deepEqual(myPath.units[1].videos.map((v) => v.state), ['active', 'active']);
    await pathService.markVideoWatched(studentId, { unitId: unit2.id, videoId: unit2VideoId });
    await pathService.markVideoWatched(studentId, { unitId: unit2.id, videoId: unit2VideoId });
    myPath = (await pathService.getPath(studentId)).topics.find((t) => t.topic.id === topic.id);
    assert.deepEqual(myPath.units[1].videos.map((v) => v.state), ['completed', 'active']);
    assert.deepEqual(myPath.units[1].steps.slice(0, 3).map((s) => s.state), ['active', 'locked', 'locked'], 'video không khóa các bước luyện');
    await assert.rejects(pathService.markVideoWatched(studentId, { unitId: unit2.id, videoId: 'khong-co' }), { status: 404 });

    // Popup video: video riêng + video buổi bài giảng (chỉ khi HV được mở buổi đó).
    const slug = `dp-path-video-${Date.now()}`;
    lessonSubject = await LessonSubject.create({ name: slug, slug, examSubjectId: slug });
    const lessonUnit = await LessonUnit.create({
      subjectId: lessonSubject._id, title: 'Buổi khóa trả phí', sortOrder: 1, videos: [{ id: 'v1', title: 'Video bài giảng', url: 'https://youtu.be/abcdefghijk' }],
    });
    await DailyPracticeUnit.updateOne({ _id: unit2.id }, { $set: { lessonUnitId: lessonUnit._id } });
    const playlist = await pathService.unitVideos(studentId, unit2.id);
    assert.equal(playlist.videos.length, 2);
    assert.equal(playlist.videos[0].state, 'completed');
    assert.equal(playlist.lesson.title, 'Buổi khóa trả phí');
    assert.equal(playlist.lesson.locked, true, 'chưa mua khóa thì không lộ link video bài giảng');
    assert.deepEqual(playlist.lesson.videos, []);

    // HV khác: chặng khóa và cơ chế thi nhảy cóc bị chặn; phải hoàn thành đủ lộ trình để mở chặng 2.
    await assert.rejects(
      service.startSession(otherStudentId, { mode: 'path', unitId: unit2.id, step: 'learn' }),
      { status: 403 },
    );
    await assert.rejects(
      service.startSession(otherStudentId, { mode: 'path', unitId: unit2.id, step: 'challenge', testOut: true }),
      { status: 403 },
    );
    await assert.rejects(
      service.startSession(otherStudentId, { mode: 'path', unitId: unit1.id, step: 'challenge', testOut: true }),
      { status: 403, message: /Chức năng thi nhảy cóc.*đã tắt/ },
    );
    // Ví còn ít: số XP báo mất phải đúng bằng số ví thật sự bị trừ.
    const setWallet = (xp) => DailyPracticeProfile.updateOne(
      { studentId: otherStudentId },
      { $set: { dailyXp: 0, purchasedXp: xp, xpTotal: xp, xpBrokeDay: '' } },
    );
    const learn = { mode: 'path', unitId: unit1.id, step: 'learn', nodeKey: 'practice-1' };
    const wrong = (s, i) => service.answerQuestion(otherStudentId, s.id, { questionId: s.questions[i].id, answer: { index: 1 } });
    const hint = (s, i) => service.useHint(otherStudentId, s.id, { questionId: s.questions[i].id });
    await setWallet(20);
    let low = await service.startSession(otherStudentId, learn);
    await setWallet(20);
    assert.equal((await wrong(low, 0)).wrongPenaltyXp, 5);
    assert.equal((await hint(low, 1)).charged, 2);
    assert.equal((await service.abandonSession(otherStudentId, low.id)).lostXp, 20);
    low = await service.startSession(otherStudentId, learn);
    await setWallet(3);
    assert.equal((await wrong(low, 0)).wrongPenaltyXp, 3);
    assert.equal((await hint(low, 1)).charged, 0);
    for (let i = 1; i < low.questions.length; i += 1) assert.equal((await wrong(low, i)).wrongPenaltyXp, 0);
    const lowResult = await service.finishSession(otherStudentId, low.id);
    assert.equal(lowResult.walletXpSpent, 3);
    assert.equal(lowResult.gainedXp, -3);
    await setWallet(500);

    for (const nodeKey of ['practice-1', 'challenge', 'practice-2', 'complete']) {
      for (const step of ['learn', 'practice', 'challenge']) {
        const s = await service.startSession(otherStudentId, { mode: 'path', unitId: unit1.id, step, nodeKey });
        const r = await playAll(otherStudentId, s, s.questions.length);
        assert.equal(r.path.passed, true);
      }
    }
    const otherPath = (await pathService.getPath(otherStudentId)).topics.find((t) => t.topic.id === topic.id);
    assert.deepEqual(otherPath.units.map((u) => u.state), ['completed', 'active']);
    assert.equal(otherPath.units[0].testedOut, false);

    // Xóa chặng: câu về "chưa xếp chặng", tiến độ chặng đó bị xóa.
    const removed = await pathService.deleteUnit(unit2.id);
    assert.equal(removed.releasedQuestions, 5);
    assert.equal(await DailyPracticePathProgress.countDocuments({ unitId: unit2.id }), 0);
    const assigned = await pathService.assignUnassigned(topic.id, { unitId: unit1.id });
    assert.equal(assigned.assigned, 5);
  } finally {
    if (lessonSubject) {
      await LessonUnit.deleteMany({ subjectId: lessonSubject._id });
      await LessonSubject.deleteOne({ _id: lessonSubject._id });
    }
    const ids = topicIds.map((id) => new mongoose.Types.ObjectId(id));
    await DailyPracticeQuestion.deleteMany({ topicId: { $in: ids } });
    await DailyPracticeUnit.deleteMany({ topicId: { $in: ids } });
    await DailyPracticeTopic.deleteMany({ _id: { $in: ids } });
    await DailyPracticePathProgress.deleteMany({ studentId: { $in: [studentId, otherStudentId] } });
    await DailyPracticeSession.deleteMany({ studentId: { $in: [studentId, otherStudentId] } });
    await DailyPracticeProfile.deleteMany({ studentId: { $in: [studentId, otherStudentId] } });
    await Student.collection.deleteMany({ _id: { $in: [studentId, otherStudentId] } });
    await mongoose.disconnect();
  }
});

test('giao diện lộ trình: web + mobile có màn lộ trình, luyện tự do và admin quản lý chặng', () => {
  const web = read('client/src/components/student/dailyPractice/DailyPracticePage.jsx');
  assert.ok(web.includes('<PathView'), 'web có màn lộ trình');
  assert.ok(web.includes('Luyện tự do'), 'web giữ chế độ luyện tự do');
  assert.ok(read('client/src/services/dailyPracticeApi.js').includes('/daily-practice/my/path'));
  const admin = read('client/src/components/admin/tabs/AdminDailyPracticeTab.jsx');
  assert.ok(admin.includes('<UnitsManager'), 'admin quản lý chặng');
  assert.ok(admin.includes('giaSuTinHoc24hClassApi.list()'), 'admin loads existing courses for path selection');
  assert.ok(admin.includes('selectedCourseTopicIds.has(String(topicRow.id))'), 'admin scopes topics to the selected course');
  assert.ok(admin.includes('dailyPracticeTopicIds: [...currentIds, topicIdToAttach]'), 'admin links topics using the existing course field');
  assert.ok(admin.includes('confirmFirstCourseTopic'), 'admin confirms the first topic scope change');
  assert.ok(admin.includes('sharedCourseCount > 1'), 'admin warns before editing a topic shared by courses');
  const mobile = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');
  assert.ok(mobile.includes('PathView'), 'mobile có màn lộ trình');
  assert.ok(mobile.includes('Luyện tự do'));
  assert.ok(web.includes('PracticeFinishOverlay') || web.includes('<Celebration'), 'web có chuỗi màn ăn mừng');
  assert.ok(
    web.includes('<PracticeTopBar') && read('client/src/components/student/dailyPractice/PracticeTopBar.jsx').includes('Combo x{combo}'),
    'web hiện combo khi đúng liên tiếp',
  );
  const webCelebration = read('client/src/components/student/dailyPractice/Celebration.jsx')
    + read('client/src/components/student/dailyPractice/PracticeCompletionModal.jsx')
    + read('shared/dailyPractice/finishResultState.mjs');
  for (const text of ['Đã luyện tập xong!', 'ngày liên tiếp', 'Hoàn thành nhiệm vụ hằng ngày!']) assert.ok(webCelebration.includes(text), text);
  assert.ok(read('client/src/components/student/dailyPractice/PathView.jsx').includes('<StepPopover'), 'web: bảng bắt đầu bật dưới nút');
  assert.ok(mobile.includes('PracticeFinishOverlay') || mobile.includes('<Celebration'), 'mobile có chuỗi màn ăn mừng');
  assert.ok(mobile.includes('<StepPopover'), 'mobile: bảng bắt đầu bật dưới nút');
  const mobileCelebration = read('thang-tin-hoc-mobile/src/components/dailyPractice/Celebration.tsx');
  for (const text of ['AchievementPopup', 'CourseTrophyStage', 'QuestStage']) assert.ok(mobileCelebration.includes(text), text);
  assert.ok(read('client/src/components/student/dailyPractice/PathView.jsx').includes('<PathVideoModal'), 'web: bấm nút video mở popup');
  const webVideo = read('client/src/components/student/dailyPractice/PathVideoModal.jsx');
  assert.ok(webVideo.includes('<StudentVideoPlayer'), 'web: popup dùng trình phát Thắng Tin Học');
  assert.ok(webVideo.includes('appearance="window"'), 'web: trình phát kiểu cửa sổ video (nút đỏ lớn)');
  assert.ok(webVideo.includes('dp-video-backdrop'), 'web: nền blur popup video');
  assert.ok(!webVideo.includes('THẮNG TIN HỌC'), 'đầu popup không còn chữ THẮNG TIN HỌC');
  assert.ok(!admin.includes('<UnitTestOutPanel'), 'admin đã bỏ mục câu hỏi kiểm tra vượt chặng nhảy cóc');
  assert.ok(!admin.includes('<UnitVideosPanel'), 'admin đã bỏ mục video danh sách cũ');
  assert.ok(admin.includes('<UnitPathNodesPanel'), 'admin quản lý nút lộ trình từng chặng');
  assert.ok(
    read('services/dailyPracticePathService.js').includes('Chức năng thi nhảy cóc (Kiểm tra vượt chặng) đã tắt'),
    'backend chặn thi nhảy cóc (testOut)',
  );
  const pathView = read('client/src/components/student/dailyPractice/PathView.jsx');
  // Chuyển trang duy nhất được phép: sang danh mục khi bấm nâng cấp mà không có khóa nào để đề xuất.
  assert.deepEqual(
    pathView.match(/\bnavigate\([^)]*\)/g),
    ["navigate('/student/courses')"],
    'nút Video trên chặng mở popup tại chỗ, không chuyển trang',
  );
  assert.ok(!webVideo.includes('Mở trang bài giảng'), 'popup video không còn nút Mở trang bài giảng');
  assert.ok(webVideo.includes('dailyPracticeApi.student.unitVideos'));
  assert.ok(mobile.includes('<PathVideoModal'), 'mobile: bấm nút video mở popup');
  const mobileVideo = read('thang-tin-hoc-mobile/src/components/dailyPractice/PathVideoModal.tsx');
  assert.ok(mobileVideo.includes('<VideoPlayerFrame'));
  assert.ok(!mobileVideo.includes('Mở trang bài giảng'), 'mobile popup video không còn nút Mở trang bài giảng');
  const mobileApi = read('thang-tin-hoc-mobile/src/services/dailyPracticeApi.ts');
  assert.ok(mobileApi.includes("call<{ topics: DpTopicPath[] }>('/path')"));
  assert.ok(mobileApi.includes('nodeKey'));
  assert.ok(read('routes/dailyPracticeRoutes.js').includes('/my/path/units/:unitId/chest/claim'));
  assert.ok(read('services/dailyPracticePathService.js').includes('claimUnitChest'));
  assert.ok(read('client/src/components/student/dailyPractice/UnitStageChest.jsx').includes('claimUnitChest'));
  assert.ok(read('client/src/services/dailyPracticeApi.js').includes('claimUnitChest'));
  assert.ok(mobile.includes('<UnitStageChest'));

  // Hiệu ứng mở rương chặng bay ra nhận 50XP + chạy số 1..50 + lớp phủ trắng
  const webChest = read('client/src/components/student/dailyPractice/UnitStageChest.jsx');
  assert.ok(webChest.includes('useAnimatedCount'), 'web UnitStageChest phải có hàm chạy số XP');
  assert.ok(webChest.includes('bg-white/90 backdrop-blur-md'), 'web UnitStageChest phải có lớp phủ trắng mờ');
  assert.ok(webChest.includes('Mở Rương Thành Công!'), 'web UnitStageChest phải có tiêu đề mở rương');

  const mobileChest = read('thang-tin-hoc-mobile/src/components/dailyPractice/UnitStageChest.tsx');
  assert.ok(mobileChest.includes('useAnimatedCount'), 'mobile UnitStageChest phải có hàm chạy số XP');
  assert.ok(mobileChest.includes('rgba(255, 255, 255'), 'mobile UnitStageChest phải có lớp phủ trắng');
  assert.ok(mobileChest.includes('Mở Rương Thành Công!'), 'mobile UnitStageChest phải có tiêu đề mở rương');
});

test('hệ thống Game Hóa GiaSuTinHoc24h: đủ 10 nhóm hiệu ứng, mascot giọt nước, bản đồ Việt Nam và quản lý âm thanh', () => {
  const animConst = read('client/src/components/student/dailyPractice/animationConstants.js');
  assert.ok(animConst.includes('GIASUTINHOC24H_ANIMATION'), 'hằng số thời lượng animation dùng chung');
  assert.ok(animConst.includes('useReducedMotion'), 'hỗ trợ prefers-reduced-motion');
  assert.ok(animConst.includes('STREAK_MILESTONES'), 'mốc chuỗi 3, 7, 30 ngày');

  const gameBtn = read('client/src/components/student/dailyPractice/GameButton.jsx');
  assert.ok(gameBtn.includes('SoundToggleButton'), 'nút bật/tắt âm thanh');
  assert.ok(gameBtn.includes('dp-game-btn'), 'nút GameButton phẳng dùng chung');

  const answerFeedback = read('client/src/components/student/dailyPractice/AnswerFeedback.jsx');
  const answerFeedbackBanner = read('client/src/components/student/dailyPractice/AnswerFeedbackBanner.jsx');
  const answerFeedbackAll = `${answerFeedback}\n${answerFeedbackBanner}`;
  assert.ok(answerFeedbackAll.includes("'Chính xác!'"), 'thông báo Chính xác! khi trả lời đúng');
  const topBarCode = read('client/src/components/student/dailyPractice/PracticeTopBar.jsx');
  assert.ok(topBarCode.includes('<AnimatedXpCounter') || answerFeedbackAll.includes('<XPRewardAnimation'), 'kích hoạt XP animation khi xác nhận XP');

  const xpReward = read('client/src/components/student/dailyPractice/XPRewardAnimation.jsx');
  assert.ok(xpReward.includes('hasClaimedRewardKey'), 'chống cộng/hiển thị XP trùng lặp');
  assert.ok(xpReward.includes('dp-xp-star-particle'), 'hạt sao vàng bay về khu vực thanh XP');
  assert.ok(xpReward.includes('AnimatedXpCounter'), 'tổng XP cập nhật chuyển số mượt');

  const progressBar = read('client/src/components/student/dailyPractice/AnimatedProgressBar.jsx');
  assert.ok(progressBar.includes('from-red-500 via-rose-500 to-red-400'), 'thanh tiến độ đỏ thương hiệu');
  assert.ok(progressBar.includes('dp-progress-complete-flash'), 'hiệu ứng hoàn thành 100% hữu hạn');

  const levelUnlock = read('client/src/components/student/dailyPractice/LevelUnlockEffect.jsx');
  assert.ok(levelUnlock.includes('Mở khóa chủ đề mới'), 'hiệu ứng mở khóa chủ đề mới');
  assert.ok(levelUnlock.includes('useNewlyUnlockedUnit'), 'tự động cập nhật trạng thái mở khóa từ dữ liệu');

  const streakCeleb = read('client/src/components/student/dailyPractice/StreakCelebration.jsx');
  assert.ok(streakCeleb.includes('ReactiveStreakFlame'), 'ngọn lửa phản ứng khi chuỗi tăng');
  assert.ok(streakCeleb.includes('STREAK_MILESTONES'), 'hiển thị các mốc 3, 7, 30 ngày');

  const mascot = read('client/src/components/student/dailyPractice/Mascot.jsx');
  for (const state of ['idle', 'correct', 'incorrect', 'learning', 'loading', 'completed', 'unlocked', 'streak', 'error']) {
    assert.ok(mascot.includes(`${state}: '/mascot/`), `Mascot hỗ trợ trạng thái ${state}`);
  }

  const achievement = read('client/src/components/student/dailyPractice/AchievementPopup.jsx')
    + read('client/src/components/student/dailyPractice/PracticeCompletionModal.jsx');
  assert.ok(achievement.includes('Tiếp tục học'), 'nút Tiếp tục học');
  assert.ok(achievement.includes('Xem lại kết quả'), 'nút Xem lại kết quả');
  assert.ok(achievement.includes('Làm lại'), 'nút Làm lại');
  assert.ok(achievement.includes('hasCelebratedSession'), 'chỉ kích hoạt chúc mừng 1 lần cho mỗi sự kiện hoàn thành');

  const pathDecor = read('client/src/components/student/dailyPractice/PathDecor.jsx');
  assert.ok(pathDecor.includes('VietnamMapBackground'), 'bản đồ hành trình học tập Việt Nam');
  assert.ok(pathDecor.includes('VIETNAM_MAINLAND_PATH'), 'bản đồ dùng viền đất liền Natural Earth');
  const pathView = read('client/src/components/student/dailyPractice/PathView.jsx');
  assert.ok(pathView.includes('VietnamJourneyStage'), 'lộ trình gắn nút lên bản đồ viewBox');
  assert.ok(read('client/src/components/student/dailyPractice/dewVietnamJourney/GiaSuTinHoc24hVietnamJourney.jsx').includes('ds-journey'), 'tích hợp bộ React mẫu DewSkill');
  assert.ok(read('shared/dailyPractice/giaSuTinHoc24hJourneyAnchors.mjs').includes('giaSuTinHoc24hAnchorsForCount'), 'mốc theo số hoạt động chặng');

  const soundUtil = read('client/src/utils/sound.js');
  assert.ok(soundUtil.includes('export const GameSoundManager'), 'GameSoundManager quản lý âm thanh');
  assert.ok(read('client/src/utils/soundMute.js').includes('saved === null ? memoryMuted'), 'mặc định bật âm thanh khi chưa cấu hình');

  // Kiểm tra giao diện trả lời trắc nghiệm GiaSuTinHoc24h (Web + Mobile) theo hình tham chiếu
  const web = read('client/src/components/student/dailyPractice/DailyPracticePage.jsx');
  const webQuestions = read('client/src/components/student/dailyPractice/Questions.jsx');
  assert.ok(webQuestions.includes('export function QuizAnswerOption'), 'Web có component QuizAnswerOption');
  assert.ok(answerFeedback.includes('export function QuizActionButtons'), 'Web có component QuizActionButtons');
  assert.ok(answerFeedbackAll.includes("'Chưa đúng!'") || answerFeedbackAll.includes("'Chưa chính xác'"), 'Web hiển thị Chưa đúng khi sai');
  assert.ok(answerFeedbackAll.includes("'Giải thích'"), 'Web có nút Giải thích');
  assert.ok(answerFeedbackAll.includes('Tiếp tục'), 'Web có nút Tiếp tục');
  assert.ok(!answerFeedbackAll.includes('retryCooldownSec'), 'Web không khóa đếm ngược Thử lại khi sai câu thường');
  assert.ok(!web.includes('retryCooldownSec'), 'Web cho phép qua câu tiếp ngay khi sai câu thường');
  assert.ok(web.includes('disabled={!videoCompleted || busy}'), 'Web chỉ khóa Tiếp tục với câu video chưa hoàn thành');
  assert.ok(progressBar.includes('export function QuizProgressBar'), 'Web có component QuizProgressBar');
  assert.ok(progressBar.includes('data-progress-xp-pill'), 'Web hiện +XP trên thanh tiến độ khi xác nhận');

  const mobile = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');
  const mobileAnswerFeedback = read('thang-tin-hoc-mobile/src/components/dailyPractice/MobileAnswerFeedback.tsx');
  assert.ok(mobileAnswerFeedback.includes("'Chính xác!'"), 'Mobile hiển thị Chính xác! khi đúng');
  assert.ok(mobileAnswerFeedback.includes('Chưa chính xác'), 'Mobile hiển thị Chưa chính xác khi sai');
  assert.ok(mobileAnswerFeedback.includes('Giải thích'), 'Mobile có nút Giải thích');
  assert.ok(mobileAnswerFeedback.includes('Tiếp tục'), 'Mobile có nút Tiếp tục');
  assert.ok(!mobileAnswerFeedback.includes('retryCooldownSec'), 'Mobile không khóa đếm ngược Thử lại khi sai câu thường');
  assert.ok(!mobile.includes('retryCooldownSec'), 'Mobile cho phép qua câu tiếp ngay khi sai câu thường');
  assert.ok(mobile.includes('disabled={!videoCompleted || busy}'), 'Mobile chỉ khóa Tiếp tục với câu video chưa hoàn thành');
});

test('luyện tập tới đâu xem video tới đó: web + mobile đồng bộ định tuyến video theo chặng đang học', () => {
  const webPathView = read('client/src/components/student/dailyPractice/PathView.jsx');
  const mobileScreen = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');
  const webGoal = read('client/src/components/student/dailyPractice/DailyPracticeGoalPanel.jsx');

  // Cả web và mobile đều có hàm continueStageTarget với chú thích và logic đúng yêu cầu
  for (const code of [webPathView, mobileScreen]) {
    assert.ok(code.includes('continueStageTarget'), 'phải có continueStageTarget');
    assert.ok(code.includes('Luyện tập tới đâu xem video tới đó'), 'phải có chú thích nghiệp vụ');
    assert.ok(code.includes('targetUnitIndex'), 'phải định vị index chặng đang học');
    assert.ok(code.includes("unit.state === 'locked'"), 'chặn không mở video chặng khóa');
    assert.ok(code.includes('preferNodeKey'), 'ưu tiên video của node đang luyện');
  }

  // Web Goal Panel giữ nguyên topicId trong query params khi bấm xem video hoặc luyện tập
  assert.ok(webGoal.includes("params.set('watch', 'stage')"));
  assert.ok(webGoal.includes("params.set('practice', 'stage')"));
  assert.ok(webGoal.includes('openPractice'));
  assert.ok(webGoal.includes('openVideo'));

  // Web PathView ưu tiên topicId đang mở thay vì nhảy về chủ đề đầu tiên
  assert.ok(webPathView.includes('currentTopic ? continueStageTarget(currentTopic) : null'));

  // Mobile DailyPracticeScreen ưu tiên topicId đang mở
  assert.ok(mobileScreen.includes('currentTopic ? continueStageTarget(currentTopic) : null'));
});

test('bài học theo mốc: 3 mức Dễ/Vừa/Khó độc lập, thứ tự 4 phần, tương thích ngược & tiến độ phần', () => {
  const unit = {
    id: 'u1',
    title: 'Windows',
    videos: [],
    pathNodes: [
      {
        key: 'bai-1',
        label: 'Màn hình nền Windows',
        icon: 'book',
        sortOrder: 0,
        active: true,
        stepVideos: {
          learn: [{ id: 'v1', title: 'Màn hình nền Windows', content: 'Nội dung cũ', fileUrl: '/uploads/doc.pdf', fileName: 'doc.pdf', url: 'https://youtu.be/abc', checks: [] }],
          practice: [],
          challenge: [],
        },
        levelConfigs: {
          easy: {
            sectionOrder: ['video', 'content', 'file', 'practice'],
            hiddenSections: ['file'],
            content: { title: 'Dễ', description: 'Mô tả dễ', body: 'Nội dung dễ' },
            files: [{ id: 'f1', title: 'Bai1.pdf', url: '/uploads/bai1.pdf', name: 'Bai1.pdf' }],
            video: { title: 'Video dễ', url: 'https://youtu.be/easy', checks: [] },
            practice: { title: 'Luyện dễ', description: '' },
          },
          medium: {
            sectionOrder: ['content', 'file', 'video', 'practice'],
            hiddenSections: [],
            content: { title: 'Vừa', description: '', body: 'Nội dung vừa' },
            files: [],
            video: { title: '', url: '', checks: [] },
            practice: { title: '', description: '' },
          },
          hard: {
            sectionOrder: ['practice', 'content', 'file', 'video'],
            hiddenSections: [],
            content: { title: '', description: '', body: '' },
            files: [],
            video: { title: '', url: '', checks: [] },
            practice: { title: '', description: '' },
          },
        },
      },
      {
        key: 'bai-legacy',
        label: 'Bài cũ',
        icon: 'book',
        sortOrder: 1,
        active: true,
        stepVideos: {
          learn: [{ id: 'v2', title: 'Bài cũ', content: 'Lý thuyết cũ', fileUrl: '/uploads/old.pdf', fileName: 'old.pdf', url: '', checks: [] }],
          practice: [],
          challenge: [],
        },
      },
    ],
  };

  const progress = new Map([
    ['u1', { completedSteps: [], watchedVideoIds: [], completedSections: ['bai-1:easy:content'] }],
  ]);
  const [computed] = pathService.computeUnits([unit], progress);
  assert.deepEqual(computed.completedSections, ['bai-1:easy:content']);

  const node1 = computed.pathNodes[0];
  assert.deepEqual(node1.levelConfigs.easy.sectionOrder, ['video', 'content', 'file', 'practice']);
  assert.deepEqual(node1.levelConfigs.easy.hiddenSections, ['file']);
  assert.equal(node1.levelConfigs.easy.content.body, 'Nội dung dễ');
  assert.equal(node1.levelConfigs.medium.content.body, 'Nội dung vừa');
  assert.notEqual(node1.levelConfigs.easy.content.body, node1.levelConfigs.medium.content.body);
  assert.deepEqual(node1.levelConfigs.hard.sectionOrder, ['practice', 'content', 'file', 'video']);

  // Tương thích ngược: bài cũ tự map vào mức easy
  const nodeLegacy = computed.pathNodes[1];
  assert.equal(nodeLegacy.levelConfigs.easy.content.body, 'Lý thuyết cũ');
  assert.equal(nodeLegacy.levelConfigs.easy.files[0].url, '/uploads/old.pdf');

  // Admin + Web + Mobile UI đủ các cấu phần
  const adminEditor = read('client/src/components/admin/tabs/AdminMilestoneEditor.jsx');
  assert.ok(adminEditor.includes('onDragStart') && adminEditor.includes('onDrop'), 'Admin hỗ trợ kéo thả');
  assert.ok(adminEditor.includes('moveSection'), 'Admin hỗ trợ mũi tên lên/xuống');
  assert.ok(adminEditor.includes('StudentPreviewModal'), 'Admin có xem trước học viên');

  const webModal = read('client/src/components/student/dailyPractice/MilestoneHubModal.jsx');
  assert.ok(webModal.includes('visibleSections') && webModal.includes('completeSection'), 'Web hiện theo thứ tự và lưu tiến độ');
  assert.ok(webModal.includes('isDiffUnlocked') && webModal.includes('#10B981'), 'Web mở khóa tuần tự Dễ → Vừa → Khó với màu trạng thái xanh');

  const mobileModal = read('thang-tin-hoc-mobile/src/components/dailyPractice/MilestoneHubModal.tsx');
  assert.ok(mobileModal.includes('visibleSections') && mobileModal.includes('completeSection'), 'Mobile hiện theo thứ tự và lưu tiến độ');
  assert.ok(
    mobileModal.includes('isDiffUnlocked') && (mobileModal.includes('#22C55E') || mobileModal.includes('#16A34A') || mobileModal.includes('#10B981')),
    'Mobile mở khóa tuần tự Dễ → Vừa → Khó với màu trạng thái xanh',
  );

  // Chưa hoàn thành cả 3 mức (Dễ + Vừa + Khó) thì mốc vẫn ở trạng thái active
  assert.equal(node1.state, 'active');

  const fullSections = [
    'bai-1:easy:video', 'bai-1:easy:content', 'bai-1:easy:practice',
    'bai-1:medium:content', 'bai-1:medium:file', 'bai-1:medium:video', 'bai-1:medium:practice',
    'bai-1:hard:practice', 'bai-1:hard:content', 'bai-1:hard:file', 'bai-1:hard:video',
  ];
  const [completedUnit] = pathService.computeUnits([unit], new Map([
    ['u1', { completedSteps: [], watchedVideoIds: [], completedSections: fullSections }],
  ]));
  assert.equal(completedUnit.pathNodes[0].state, 'completed', 'Hoàn thành cả 3 mức mới tính là hoàn thành bài học');

  // Kiểm tra chế độ khóa/mở khóa từng bài (lockMode) và chống tua video (antiSeek)
  const lockUnit = {
    id: 'u-lock',
    title: 'Chặng kiểm tra khóa',
    pathNodes: [
      { key: 'b1', label: 'Bài 1', icon: 'book', sortOrder: 0, lockMode: 'sequential', levelConfigs: { easy: { video: { url: 'https://youtu.be/abc123456', antiSeek: false }, sequentialSections: false } } },
      { key: 'b2', label: 'Bài 2', icon: 'book', sortOrder: 1, lockMode: 'unlocked', levelConfigs: { easy: { content: { body: 'Nội dung 2' } } } },
      { key: 'b3', label: 'Bài 3', icon: 'book', sortOrder: 2, lockMode: 'locked', levelConfigs: { easy: { content: { body: 'Nội dung 3' } } } },
    ],
  };
  const [lockComputed] = pathService.computeUnits([lockUnit], new Map());
  assert.equal(lockComputed.pathNodes[0].levelConfigs.easy.video.antiSeek, false);
  assert.equal(lockComputed.pathNodes[0].levelConfigs.easy.sequentialSections, false);
  assert.equal(lockComputed.pathNodes[1].state, 'active', 'lockMode=unlocked mở sẵn dù bài trước chưa xong');
  assert.equal(lockComputed.pathNodes[2].state, 'locked', 'lockMode=locked luôn khóa');

  const webVideoModal = read('client/src/components/student/dailyPractice/PathVideoModal.jsx');
  assert.ok(webVideoModal.includes('current.antiSeek !== false'), 'Web hỗ trợ bật/tắt chống tua');
  const mobileVideoModal = read('thang-tin-hoc-mobile/src/components/dailyPractice/PathVideoModal.tsx');
  assert.ok(mobileVideoModal.includes('current.antiSeek !== false'), 'Mobile hỗ trợ bật/tắt chống tua');
  assert.ok(webModal.includes('isSectionUnlocked'), 'Web hỗ trợ khóa tuần tự từng phần');
  assert.ok(mobileModal.includes('isSectionUnlocked'), 'Mobile hỗ trợ khóa tuần tự từng phần');

  const pathServiceSrc = read('services/dailyPracticePathService.js');
  assert.ok(pathServiceSrc.includes("const nodeUnlocked = view.state !== 'locked' && node.state !== 'locked';"), 'Hiển thị danh sách video theo bài nhưng giữ trạng thái khóa theo bài');
  assert.ok(pathServiceSrc.includes('isDiffUnlockedInNode(node, diff)') && pathServiceSrc.includes('isVideoSectionUnlockedInNode(node, diff)'), 'Chỉ mở khóa xem video của mức độ và phần đã mở');
  assert.ok(pathServiceSrc.includes("throw httpError(403, 'Bài học này chưa mở')"), 'Chặn đánh dấu đã xem video của bài đang khóa');
});
