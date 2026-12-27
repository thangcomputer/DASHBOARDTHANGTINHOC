'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');

const ROOT = path.join(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

const TEST_DB = process.env.TEST_DATABASE_URI || '';
const dbSkip = /test/i.test(TEST_DB) ? false : 'TEST_DATABASE_URI (test DB) chưa cấu hình';

test('wiring route + Web + Mobile gọi API claim XP thật cho Nhiệm vụ hôm nay', () => {
  const routes = read('routes/dailyPracticeRoutes.js');
  assert.match(routes, /router\.post\('\/my\/daily-quests\/:questId\/claim',\s*\.\.\.requireStudent/);

  const webApi = read('client/src/services/dailyPracticeApi.js');
  assert.match(webApi, /claimDailyQuest:/);
  assert.match(webApi, /\/daily-practice\/my\/daily-quests\//);
  assert.match(webApi, /claimedDailyQuestIds/);

  const webCard = read('client/src/components/duo/DuoDailyQuestsCard.jsx');
  assert.match(webCard, /dailyPracticeApi\.student\.claimDailyQuest\(quest\.id\)/);
  assert.match(webCard, /claimedQuestIds/);

  const webPractice = read('client/src/components/student/dailyPractice/DailyPracticePage.jsx');
  assert.equal((webPractice.match(/claimedQuestIds=\{stats\?\.claimedDailyQuestIds\}/g) || []).length, 2);

  const webOverview = read('client/src/components/student/StudentOverviewTab.jsx');
  assert.match(webOverview, /claimedQuestIds=\{practiceStats\?\.claimedDailyQuestIds\}/);
  assert.doesNotMatch(webOverview, /playedToday \? 10 : 0/);

  const mobApi = read('thang-tin-hoc-mobile/src/services/dailyPracticeApi.ts');
  assert.match(mobApi, /claimDailyQuest:/);
  assert.match(mobApi, /\/daily-quests\/\$\{encodeURIComponent\(questId\)\}\/claim/);
  assert.match(mobApi, /claimedDailyQuestIds/);

  const mobCard = read('thang-tin-hoc-mobile/src/components/duo/DuoDailyQuestsCard.tsx');
  assert.match(mobCard, /dailyPracticeApi\.claimDailyQuest\(quest\.id\)/);
  assert.match(mobCard, /claimedQuestIds/);

  const mobPractice = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');
  assert.equal((mobPractice.match(/claimedQuestIds=\{stats\?\.claimedDailyQuestIds\}/g) || []).length, 2);

  const mobHome = read('thang-tin-hoc-mobile/src/screens/HomeScreen.tsx');
  assert.match(mobHome, /claimedQuestIds=\{practiceStats\?\.claimedDailyQuestIds\}/);
  assert.doesNotMatch(mobHome, /playedToday \? 10 : 0/);
});

test('claimDailyQuest cộng XP thật, chống nhận trùng đồng thời và không tự cộng trong getOverview', { skip: dbSkip }, async () => {
  await mongoose.connect(TEST_DB);
  const Student = require('../../models/Student');
  const DailyPracticeProfile = require('../../models/DailyPracticeProfile');
  const DailyPracticePathProgress = require('../../models/DailyPracticePathProgress');
  const LmsXpGrant = require('../../models/LmsXpGrant');
  const LmsLearnerProgress = require('../../models/LmsLearnerProgress');
  const StudyTimeLog = require('../../models/StudyTimeLog');
  const service = require('../../services/dailyPracticeService');
  const learningGoalService = require('../../services/learningGoalService');

  const studentId = new mongoose.Types.ObjectId();
  const day = learningGoalService.vnDayKey();
  await Promise.all([LmsXpGrant.init(), DailyPracticeProfile.init(), StudyTimeLog.init()]);

  try {
    await Student.collection.insertOne({
      _id: studentId,
      name: 'HV Daily Quest Test',
      accountType: 'dewskill',
      freePortal: true,
    });

    // 1. Sai questId => 400
    await assert.rejects(
      service.claimDailyQuest(studentId, 'invalid_quest'),
      { status: 400 },
    );

    // 2. Chưa đủ điều kiện => 400 và không cộng XP
    await assert.rejects(service.claimDailyQuest(studentId, 'quiz'), { status: 400 });
    await assert.rejects(service.claimDailyQuest(studentId, 'video'), { status: 400 });
    await assert.rejects(service.claimDailyQuest(studentId, 'xp'), { status: 400 });
    assert.equal(await LmsXpGrant.countDocuments({ studentId, reason: 'daily_quest' }), 0);

    // 3. Tạo đủ dữ liệu hoạt động trong ngày: 10 câu + 1 video + 50 XP (1 rương chặng)
    await StudyTimeLog.updateOne(
      { studentId, day },
      { $set: { questions: 10, videos: 1, minutes: 10 } },
      { upsert: true },
    );
    await DailyPracticePathProgress.create({
      studentId,
      unitId: new mongoose.Types.ObjectId(),
      topicId: new mongoose.Types.ObjectId(),
      chestClaimedAt: new Date(),
    });

    // 4. getOverview KHÔNG tự động cộng XP nhiệm vụ ngày trước khi bấm Mở rương
    const ovBefore = await service.getOverview(studentId);
    assert.deepEqual(ovBefore.stats.claimedDailyQuestIds, []);
    assert.equal(ovBefore.stats.todayQuestions, 10);
    assert.equal(ovBefore.stats.todayVideos, 1);
    assert.ok(ovBefore.stats.todayXp >= 50);
    assert.equal(await LmsXpGrant.countDocuments({ studentId, reason: 'daily_quest' }), 0);

    const profileBefore = await DailyPracticeProfile.findOne({ studentId }).lean();
    const walletBefore = Number(profileBefore.xpTotal) || 0;
    const dailyBefore = Number(profileBefore.dailyXp) || 0;
    const studyBefore = Number(profileBefore.studyXpTotal) || 0;
    const todayXpBefore = ovBefore.stats.todayXp;

    // 5. Nhận đồng thời 2 request cho 'quiz' (+20 XP) -> chỉ cộng 1 lần
    const [qRes1, qRes2] = await Promise.all([
      service.claimDailyQuest(studentId, 'quiz'),
      service.claimDailyQuest(studentId, 'quiz'),
    ]);
    assert.equal(qRes1.xp + qRes2.xp, 20);
    assert.equal([qRes1.already, qRes2.already].filter(Boolean).length, 1);
    assert.ok(qRes1.claimedDailyQuestIds.includes('quiz'));

    // 6. Nhận lại tuần tự -> already: true, xp: 0
    const qAgain = await service.claimDailyQuest(studentId, 'quiz');
    assert.equal(qAgain.already, true);
    assert.equal(qAgain.xp, 0);

    // 7. Nhận 'video' (+15 XP) và 'xp' (+25 XP)
    const vRes = await service.claimDailyQuest(studentId, 'video');
    assert.equal(vRes.already, false);
    assert.equal(vRes.xp, 15);

    const xRes = await service.claimDailyQuest(studentId, 'xp');
    assert.equal(xRes.already, false);
    assert.equal(xRes.xp, 25);
    assert.deepEqual([...xRes.claimedDailyQuestIds].sort(), ['quiz', 'video', 'xp']);

    // 8. Kiểm tra số dư DB: cộng đúng +60 vào studyXpTotal, LmsLearnerProgress.xpTotal, LmsXpGrant và todayXp; không đổi ví chi tiêu
    const profileAfter = await DailyPracticeProfile.findOne({ studentId }).lean();
    const lmsAfter = await LmsLearnerProgress.findOne({ studentId }).lean();
    const grants = await LmsXpGrant.find({ studentId, reason: 'daily_quest' }).lean();
    assert.equal(grants.length, 3);
    assert.equal(grants.reduce((s, g) => s + g.amount, 0), 60);
    assert.equal((Number(profileAfter.studyXpTotal) || 0) - studyBefore, 60);
    assert.equal(Number(lmsAfter.xpTotal) || 0, 60);
    assert.equal(Number(profileAfter.xpTotal) || 0, walletBefore, 'không đổi ví chi tiêu xpTotal');
    assert.equal(Number(profileAfter.dailyXp) || 0, dailyBefore, 'không đổi dailyXp');
    assert.equal(xRes.todayXp, todayXpBefore + 60);
  } finally {
    await Promise.all([
      Student.deleteOne({ _id: studentId }),
      DailyPracticeProfile.deleteOne({ studentId }),
      DailyPracticePathProgress.deleteMany({ studentId }),
      LmsXpGrant.deleteMany({ studentId }),
      LmsLearnerProgress.deleteMany({ studentId }),
      StudyTimeLog.deleteMany({ studentId }),
    ]);
    await mongoose.disconnect();
  }
});
