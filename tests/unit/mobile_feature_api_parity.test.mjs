import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

describe('Mobile App vs Web App feature & API parity', () => {
  it('opens real API access when a GiaSuTinHoc24h student owns a course', () => {
    const authCtx = read('thang-tin-hoc-mobile/src/app/AuthContext.tsx');
    assert.match(authCtx, /overview\?\.subscription\?\.hasOwnedClass === true/);

    const mockService = read('thang-tin-hoc-mobile/src/services/mockService.ts');
    assert.match(mockService, /user\.hasOwnedClass === true/);
    assert.match(mockService, /user\.subscription\?\.hasOwnedClass === true/);

    const studentQuizApi = read('thang-tin-hoc-mobile/src/services/studentQuizApi.ts');
    assert.match(studentQuizApi, /user\.hasOwnedClass === true/);

    const evalApi = read('thang-tin-hoc-mobile/src/services/evaluationApi.ts');
    assert.match(evalApi, /hasOwnedCourse/);
    assert.match(evalApi, /user\.hasOwnedClass === true/);
  });

  it('merges /meet-classes/mine into ScheduleScreen and provides 1-tap Meet join', () => {
    const meetApi = read('thang-tin-hoc-mobile/src/services/meetClassApi.ts');
    assert.match(meetApi, /\/meet-classes\/mine/);

    const mockService = read('thang-tin-hoc-mobile/src/services/mockService.ts');
    assert.match(mockService, /fetchMyMeetClasses/);
    assert.match(mockService, /mapMeetClassToScheduleItem/);
    assert.match(mockService, /isMeetClass:\s*true/);

    const featureScreens = read('thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx');
    assert.match(featureScreens, /if \(item\.isMeetClass\) return true;/);
    assert.match(featureScreens, /Vào Meet/);
    assert.match(featureScreens, /Vào lớp Google Meet/);
  });

  it('includes all 3 XP shop boost items and student XP shop entry points', () => {
    const catalogJson = JSON.parse(read('shared/dailyPractice/xpShopCatalog.json'));
    const boostIds = catalogJson.filter((i) => i.category === 'boost').map((i) => i.id);
    assert.deepEqual(boostIds, ['ice_shield', 'double_xp_15m', 'streak_recovery']);

    const boostWrapper = read('thang-tin-hoc-mobile/src/constants/xpShopBoosts.ts');
    assert.match(boostWrapper, /shared\/dailyPractice\/xpShopCatalog\.json/);
    assert.match(boostWrapper, /XP_SHOP_BOOST_ITEMS/);

    const shopModal = read('thang-tin-hoc-mobile/src/components/dailyPractice/GiaSuTinHoc24hXPShopModal.tsx');
    assert.match(shopModal, /VẬT PHẨM HỖ TRỢ HỌC TẬP/);
    assert.match(shopModal, /PHỤ KIỆN MASCOT DEWSKILL/);
    assert.match(shopModal, /XP_SHOP_BOOST_ITEMS/);
    assert.match(shopModal, /redeemBoost/);

    const nav = read('thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx');
    assert.match(nav, /GiaSuTinHoc24hXpShopOverlayHost/);
    assert.match(nav, /user\.role === 'student'/);
    assert.match(nav, /destination === 'DewXpShop'/);
    assert.match(nav, /openXpShopModal\(\)/);

    const dpScreen = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');
    assert.match(dpScreen, /openXpShopModal\(\)/);

    const hero = read('thang-tin-hoc-mobile/src/components/dailyPractice/DailyPracticeHero.tsx');
    assert.match(hero, /openXpShopModal\(\)/);
  });

  it('supports ribbon_sim interactive question type on mobile Daily Practice', () => {
    const ribbonJson = JSON.parse(read('shared/dailyPractice/ribbonPresets.json'));
    assert.ok(ribbonJson.word && ribbonJson.excel && ribbonJson.powerpoint);

    const ribbonPresets = read('thang-tin-hoc-mobile/src/constants/ribbonPresets.ts');
    assert.match(ribbonPresets, /shared\/dailyPractice\/ribbonPresets\.json/);

    const dpApi = read('thang-tin-hoc-mobile/src/services/dailyPracticeApi.ts');
    assert.match(dpApi, /'ribbon_sim'/);
    assert.match(dpApi, /ribbon_sim:\s*\{/);

    const dpScreen = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');
    assert.match(dpScreen, /RibbonSimulatorQuestion/);
    assert.match(dpScreen, /question\.type === 'ribbon_sim'/);
  });

  it('upgrades CertPrep API & Player with matching, true_false_grid, feedbackMode, prompt download, and answer-file upload', () => {
    const certApi = read('thang-tin-hoc-mobile/src/services/certPrepApi.ts');
    assert.match(certApi, /getPrompt\(/);
    assert.match(certApi, /\/cert-prep\/tests\/.*\/prompt/);
    assert.match(certApi, /uploadAnswerFile\(/);
    assert.match(certApi, /\/cert-prep\/sessions\/.*\/answer-file/);
    assert.match(certApi, /matchingItems/);
    assert.match(certApi, /matchingTargets/);
    assert.match(certApi, /feedbackMode/);

    const certScreens = read('thang-tin-hoc-mobile/src/screens/CertPrepScreens.tsx');
    assert.match(certScreens, /question\.type === 'matching'/);
    assert.match(certScreens, /question\.type === 'true_false_grid'/);
    assert.match(certScreens, /Hiển thị đáp án/);
    assert.match(certScreens, /Hiện đáp án đúng \/ sai khi làm bài/);
    assert.match(certScreens, /DocumentPicker\.getDocumentAsync/);
    assert.match(certScreens, /handleUploadAnswerFile/);
  });

  it('matches Web CommandPalette & AIQuotaMeter search modal layout in QuickAiPopupModal.tsx', () => {
    const quickAi = read('thang-tin-hoc-mobile/src/components/QuickAiPopupModal.tsx');
    assert.match(quickAi, /VD: Hàm này để làm gì và cách sử dụng/);
    assert.match(quickAi, /Dung lượng hỏi AI:/);
    assert.match(quickAi, /Sẵn sàng/);
    assert.match(quickAi, /GỢI Ý CÂU HỎI MẪU/);
    assert.match(quickAi, /ĐIỀU HƯỚNG NHANH/);
    assert.match(quickAi, /Trang chủ học tập/);
    assert.match(quickAi, /readLastStudySession/);
  });
});
