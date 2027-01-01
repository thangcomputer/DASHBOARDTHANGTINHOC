import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import {
  findRibbonCommand,
  getRibbonPresetTabs,
  gradeRibbonAnswer,
  resolveInitialRibbonTabId,
} from '../../shared/dailyPractice/ribbonPresets.mjs';
import {
  DEFAULT_MASCOT_ID,
  XP_SHOP_ACCESSORY_ITEMS,
  XP_SHOP_BOOST_ITEMS,
  canAffordShopItem,
  getDoubleXpRemainingSeconds,
  getXpShopItem,
  isDoubleXpActive,
  normalizeMascotId,
  normalizeOwnedMascotIds,
} from '../../shared/dailyPractice/xpShopCatalog.mjs';
import {
  DEFAULT_GIASUTINHOC24H_MASCOT_IMAGE,
  GIASUTINHOC24H_MASCOTS,
  getGiaSuTinHoc24hMascotById,
} from '../../client/src/constants/giaSuTinHoc24hMascots.js';

const require = createRequire(import.meta.url);
const rules = require('../../services/dailyPracticeRules.js');

const ROOT = path.resolve(import.meta.dirname, '../..');

test('ribbonPresets & dailyPracticeRules: validate, ần đáp án trong publicQuestion, chấm đúng/sai và gợi ý tab', () => {
  const wordTabs = getRibbonPresetTabs('word');
  const validated = rules.validateQuestion({
    type: 'ribbon_sim',
    difficulty: 'medium',
    app: 'word',
    prompt: 'Nhấn đúng nút Tạo Mục Lục Tự Động (Table of Contents) trên thanh công cụ Word bên dưới',
    correctTabId: 'references',
    correctCommandId: 'table_of_contents',
    explanation: 'Vào thẻ References để chèn Table of Contents cho văn bản Word.',
  });

  assert.equal(validated.type, 'ribbon_sim');
  assert.equal(validated.app, 'word');
  assert.equal(validated.correctTabId, 'references');
  assert.equal(validated.correctCommandId, 'table_of_contents');
  assert.equal(validated.xpReward, 10);
  assert.ok(validated.tabs.length >= 7);

  const pub = rules.publicQuestion({ _id: 'q1', ...validated });
  assert.equal(pub.type, 'ribbon_sim');
  assert.equal(pub.app, 'word');
  assert.equal(pub.xpReward, 10);
  assert.equal(pub.correctTabId, undefined);
  assert.equal(pub.correctCommandId, undefined);

  assert.equal(rules.gradeAnswer(validated, { tabId: 'references', commandId: 'table_of_contents' }), true);
  assert.equal(rules.gradeAnswer(validated, { tabId: 'home', commandId: 'table_of_contents' }), false);
  assert.equal(rules.gradeAnswer(validated, { tabId: 'references', commandId: 'add_text' }), false);

  assert.equal(gradeRibbonAnswer(validated, { tabId: 'references', commandId: 'table_of_contents' }), true);
  assert.equal(resolveInitialRibbonTabId(wordTabs, 'references'), 'home');

  const view = rules.correctAnswerView(validated);
  assert.equal(view.text, 'Vào thẻ References → chọn Table of Contents');

  const hint = rules.hintReveal(validated);
  assert.equal(hint.reveal.tabId, 'references');

  const cmdInfo = findRibbonCommand(wordTabs, 'references', 'table_of_contents');
  assert.equal(cmdInfo.pathText, 'Vào thẻ References → chọn Table of Contents');
});

test('6 file PNG Mascot chuẩn tồn tại trên cả Web & Mobile (magic bytes 89 50 4E 47)', () => {
  const filenames = [
    'mascot-graduation.png',
    'mascot-coder.png',
    'mascot-astronaut.png',
    'mascot-gaming.png',
    'mascot-superhero.png',
    'mascot-mos-crown.png',
  ];
  for (const filename of filenames) {
    for (const dir of ['client/public/assets/mascots', 'thang-tin-hoc-mobile/src/assets/mascots']) {
      const fullPath = path.join(ROOT, dir, filename);
      assert.ok(fs.existsSync(fullPath), `Thiếu file PNG: ${fullPath}`);
      const buf = fs.readFileSync(fullPath);
      assert.ok(buf.length > 1000, `File PNG quá nhỏ: ${fullPath}`);
      assert.deepEqual(
        [buf[0], buf[1], buf[2], buf[3]],
        [0x89, 0x50, 0x4e, 0x47],
        `Sai PNG magic bytes: ${fullPath}`,
      );
    }
  }
});

test('GIASUTINHOC24H_MASCOTS, xpShopCatalog & applyStudyXpSpend: đủ 6 Mascot tĩnh, chuẩn hóa legacy ID, chỉ trừ trên studyXpTotal', () => {
  assert.equal(XP_SHOP_BOOST_ITEMS.length, 3);
  assert.equal(XP_SHOP_ACCESSORY_ITEMS.length, 6);
  assert.equal(GIASUTINHOC24H_MASCOTS.length, 6);

  assert.equal(getXpShopItem('ice_shield')?.price, 150);
  assert.equal(getXpShopItem('double_xp_15m')?.price, 120);
  assert.equal(getXpShopItem('streak_recovery')?.price, 250);

  assert.equal(getXpShopItem('graduation')?.price, 0);
  assert.equal(getXpShopItem('coder')?.price, 150);
  assert.equal(getXpShopItem('astronaut')?.price, 200);
  assert.equal(getXpShopItem('gaming')?.price, 250);
  assert.equal(getXpShopItem('superhero')?.price, 350);
  assert.equal(getXpShopItem('mos_crown')?.price, 400);

  // Tương thích ngược legacy ID
  assert.equal(getXpShopItem('dev_glasses')?.id, 'coder');
  assert.equal(getXpShopItem('astronaut_helmet')?.id, 'astronaut');
  assert.equal(normalizeMascotId('dev_glasses'), 'coder');
  assert.equal(normalizeMascotId('astronaut_helmet'), 'astronaut');
  assert.equal(normalizeMascotId('unknown_mascot'), DEFAULT_MASCOT_ID);
  assert.deepEqual(normalizeOwnedMascotIds(['dev_glasses']), ['graduation', 'coder']);
  assert.deepEqual(rules.normalizeOwnedMascotIds(['astronaut_helmet']), ['graduation', 'astronaut']);

  // Fallback helper
  assert.equal(getGiaSuTinHoc24hMascotById('invalid_id').image, DEFAULT_GIASUTINHOC24H_MASCOT_IMAGE);
  assert.equal(getGiaSuTinHoc24hMascotById('mos_crown').xpCost, 400);

  assert.equal(canAffordShopItem(380, getXpShopItem('mos_crown')), false);
  assert.equal(canAffordShopItem(400, getXpShopItem('mos_crown')), true);

  const afterSpend = rules.applyStudyXpSpend(
    { studyXpTotal: 380, dailyXp: 60, purchasedXp: 100, xpTotal: 160 },
    150,
  );
  assert.equal(afterSpend.studyXpTotal, 230);
  assert.equal(afterSpend.dailyXp, 60);
  assert.equal(afterSpend.purchasedXp, 100);
  assert.equal(afterSpend.xpTotal, 160);

  assert.throws(() => rules.applyStudyXpSpend({ studyXpTotal: 100 }, 150), /Không đủ XP/);
});

test('Khiên Giọt Băng, Khôi phục chuỗi ngày (24h) và Nhân đôi XP 15 phút', () => {
  const today = '2026-11-29';
  const twoDaysAgo = '2026-11-27';

  // Có Khiên Giọt Băng khi lỡ 1 ngày -> bảo vệ chuỗi
  const protectedProfile = { streak: 5, lastPlayedDay: twoDaysAgo, streakFreezeCount: 1 };
  assert.equal(rules.canUseStreakFreeze(protectedProfile, today), true);
  assert.equal(rules.liveStreak(protectedProfile, today), 5);
  assert.equal(rules.nextStreak(protectedProfile, today), 6);
  assert.equal(rules.streakStatus(protectedProfile, today).freezeProtected, true);

  // Không có khiên khi lỡ 1 ngày -> có thể Khôi phục chuỗi ngày trong 24h
  const brokenProfile = { streak: 5, lastPlayedDay: twoDaysAgo, streakFreezeCount: 0 };
  assert.equal(rules.canUseStreakFreeze(brokenProfile, today), false);
  assert.equal(rules.canRecoverBrokenStreak(brokenProfile, today), true);
  assert.equal(rules.liveStreak(brokenProfile, today), 0);

  // Đứt quá 2 ngày -> không còn trong cửa sổ 24h
  assert.equal(rules.canRecoverBrokenStreak({ streak: 5, lastPlayedDay: '2026-11-26', streakFreezeCount: 0 }, today), false);

  // Nhân đôi XP timer
  const now = 1_700_000_000_000;
  const until = new Date(now + 15 * 60 * 1000).toISOString();
  assert.equal(isDoubleXpActive(until, now), true);
  assert.equal(getDoubleXpRemainingSeconds(until, now), 900);
  assert.equal(isDoubleXpActive(until, now + 16 * 60 * 1000), false);
});

test('GiaSuTinHoc24hXPShop, GiaSuTinHoc24hMascotAvatar & 4 vị trí đồng bộ Web + Mobile (tĩnh, không emoji AI, cô lập GiaSuTinHoc24h)', () => {
  const ribbonCmp = fs.readFileSync(path.join(ROOT, 'client/src/components/student/dailyPractice/RibbonSimulatorQuestion.jsx'), 'utf8');
  const shopCmp = fs.readFileSync(path.join(ROOT, 'client/src/components/student/dailyPractice/GiaSuTinHoc24hXPShop.jsx'), 'utf8');
  const avatarCmp = fs.readFileSync(path.join(ROOT, 'client/src/components/student/dailyPractice/GiaSuTinHoc24hMascotAvatar.jsx'), 'utf8');
  const editableAvatarCmp = fs.readFileSync(path.join(ROOT, 'client/src/components/EditableAvatar.jsx'), 'utf8');
  const overviewCmp = fs.readFileSync(path.join(ROOT, 'client/src/components/student/StudentOverviewTab.jsx'), 'utf8');
  const profileCmp = fs.readFileSync(path.join(ROOT, 'client/src/components/student/StudentProfileTab.jsx'), 'utf8');
  const stageHeaderCmp = fs.readFileSync(path.join(ROOT, 'client/src/components/student/dailyPractice/PathUnitStageHeader.jsx'), 'utf8');
  const completionModalCmp = fs.readFileSync(path.join(ROOT, 'client/src/components/student/dailyPractice/PracticeCompletionModal.jsx'), 'utf8');
  const streakModalCmp = fs.readFileSync(path.join(ROOT, 'client/src/components/student/dailyPractice/StreakCelebrationModal.jsx'), 'utf8');
  const sidebarCmp = fs.readFileSync(path.join(ROOT, 'client/src/components/AppSidebar.jsx'), 'utf8');
  const appCmp = fs.readFileSync(path.join(ROOT, 'client/src/App.jsx'), 'utf8');

  assert.ok(ribbonCmp.includes('Thực hành tương tác'));
  assert.ok(ribbonCmp.includes('Chạm để chọn ✓'));
  assert.ok(ribbonCmp.includes('ring-4 ring-emerald-300 bg-emerald-50'));
  assert.ok(ribbonCmp.includes('dew-animate-pop') && ribbonCmp.includes('dew-animate-shake'));

  // GiaSuTinHoc24hMascotAvatar phải tĩnh, có onError fallback
  assert.ok(avatarCmp.includes('object-contain select-none'));
  assert.ok(avatarCmp.includes('onError'));
  assert.ok(avatarCmp.includes('DEFAULT_GIASUTINHOC24H_MASCOT_IMAGE'));
  assert.ok(!/animate-bounce|animate-pulse|dp-bounce|dp-float/.test(avatarCmp));

  // GiaSuTinHoc24hXPShop đủ 6 mẫu, popup xác nhận, 4 trạng thái nút, không emoji AI
  assert.ok(shopCmp.includes('Cửa hàng Đổi XP'));
  assert.ok(shopCmp.includes('grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'));
  assert.ok(shopCmp.includes('unlockMascot') && shopCmp.includes('equipMascot'));
  assert.ok(shopCmp.includes('Xác nhận đổi XP'));
  assert.ok(shopCmp.includes('Đang dùng') && shopCmp.includes('Trang bị') && shopCmp.includes('Mở khóa ·') && shopCmp.includes('Cần thêm'));
  assert.ok(shopCmp.includes('whitespace-nowrap'));
  assert.ok(shopCmp.includes('isGiaSuTinHoc24hAccount()'));
  assert.ok(shopCmp.includes('dewSound.complete()'));
  assert.ok(!/[✨⚡🔥]/.test(shopCmp), 'GiaSuTinHoc24hXPShop không được chứa emoji AI');

  // 4 vị trí Web đều dùng Mascot avatar (trực tiếp hoặc qua DewMascotCoachAvatar) & giữ nguyên Center
  assert.ok(overviewCmp.includes('DewMascotCoachAvatar') || overviewCmp.includes('GiaSuTinHoc24hMascotAvatar'));
  assert.ok(stageHeaderCmp.includes('DewMascotCoachAvatar') || stageHeaderCmp.includes('GiaSuTinHoc24hMascotAvatar'));
  assert.ok(profileCmp.includes('data-dewskill-profile-mascot') && profileCmp.includes('Đổi phụ kiện'));
  assert.ok(editableAvatarCmp.includes('isFreePortal') && editableAvatarCmp.includes('<GiaSuTinHoc24hMascotAvatar'));
  assert.ok(completionModalCmp.includes('isGiaSuTinHoc24hAccount()') && completionModalCmp.includes('<DewFinishMascotSvg'));
  assert.ok(streakModalCmp.includes('<GiaSuTinHoc24hMascotAvatar'));

  // Mobile app sync
  const mobHome = fs.readFileSync(path.join(ROOT, 'thang-tin-hoc-mobile/src/screens/HomeScreen.tsx'), 'utf8');
  const mobPath = fs.readFileSync(path.join(ROOT, 'thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx'), 'utf8');
  const mobProfile = fs.readFileSync(path.join(ROOT, 'thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx'), 'utf8');
  const mobPopup = fs.readFileSync(path.join(ROOT, 'thang-tin-hoc-mobile/src/components/dailyPractice/AchievementPopup.tsx'), 'utf8');
  assert.ok((mobHome.includes('DewMascotCoachAvatar') || mobHome.includes('GiaSuTinHoc24hMascotAvatar')) && mobHome.includes('GiaSuTinHoc24hXPShopModal'));
  assert.ok(mobPath.includes('GiaSuTinHoc24hMascotAvatar') && mobPath.includes('isGiaSuTinHoc24h={isGiaSuTinHoc24hStudent}'));
  assert.ok(mobProfile.includes('GiaSuTinHoc24hMascotAvatar') && mobProfile.includes('Đổi phụ kiện'));
  assert.ok((mobPopup.includes('DewFinishMascotSvg') || mobPopup.includes('GiaSuTinHoc24hMascotAvatar')) && mobPopup.includes('isGiaSuTinHoc24h'));

  assert.ok(sidebarCmp.includes("path: '/student/xp-shop'") && sidebarCmp.includes('FREE_PORTAL_STUDENT_ITEMS'));
  assert.ok(appCmp.includes("path=\"/student/xp-shop\"") && appCmp.includes('GiaSuTinHoc24hXPShop'));
});
