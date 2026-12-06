import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildStreakCoachLine, buildStageCoachLine } from '../../shared/dailyPractice/mascotCoachLines.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

test('buildStreakCoachLine matches exact 3 streak states in Vietnamese and English', () => {
  const lostLine = buildStreakCoachLine({ callName: 'bạn Thăng', streak: 0, streakState: 'lost', lang: 'vi' });
  assert.equal(lostLine, 'Bạn đã bỏ học lâu rồi đó Thăng ơi, hãy vào luyện tập ngay nào!');

  const day1Line = buildStreakCoachLine({ callName: 'bạn Thăng', streak: 1, streakState: 'active', lang: 'vi' });
  assert.equal(day1Line, 'Hãy luyện tiếp bài mới đi nào bạn Thăng, không được lười đó!');

  const streak2Line = buildStreakCoachLine({ callName: 'bạn Thăng', streak: 2, streakState: 'active', lang: 'vi' });
  assert.equal(streak2Line, 'Bạn Thăng đang giữ chuỗi 2 ngày rồi đó, học thêm 1 bài hôm nay cho chắc nhé!');

  const enLine = buildStreakCoachLine({ callName: 'Thang', streak: 3, streakState: 'active', lang: 'en' });
  assert.match(enLine, /3-day streak/);
});

test('buildStageCoachLine adapts to <30%, 30%-69%, >=70%, and completed stages', () => {
  const startLine = buildStageCoachLine({ callName: 'bạn Thăng', stageTitle: 'Khởi động & Màn hình nền Windows', progressPct: 20, lang: 'vi' });
  assert.equal(startLine, 'Chào bạn Thăng, cùng chinh phục Khởi động & Màn hình nền Windows ngay thôi nào!');

  const midLine = buildStageCoachLine({ callName: 'bạn Thăng', stageTitle: 'Khởi động & Màn hình nền Windows', progressPct: 50, lang: 'vi' });
  assert.equal(midLine, 'Tiến độ 50% rồi đó bạn Thăng, cố thêm chút nữa nha!');

  const nearLine = buildStageCoachLine({ callName: 'bạn Thăng', stageTitle: 'Khởi động & Màn hình nền Windows', progressPct: 70, lang: 'vi' });
  assert.equal(nearLine, 'Bạn Thăng sắp xong Khởi động & Màn hình nền Windows rồi, làm nốt mấy bài cuối nhé!');

  const doneLine = buildStageCoachLine({ callName: 'bạn Thăng', stageTitle: 'Khởi động & Màn hình nền Windows', progressPct: 100, done: true, lang: 'vi' });
  assert.match(doneLine, /hoàn thành xuất sắc/);
});

test('DewMascotCoach floats at high z-index, auto-hides after 10s, and re-summons on mascot click for DewSkill Web and Mobile', () => {
  const webOverview = fs.readFileSync(path.join(rootDir, 'client/src/components/student/StudentOverviewTab.jsx'), 'utf8');
  assert.match(webOverview, /useDewMascotCoach/);
  assert.match(webOverview, /getStreakCoachLine/);
  assert.match(webOverview, /!overflow-visible/);
  assert.match(webOverview, /isVisible=\{overviewCoach\.isBubbleVisible\}/);
  assert.match(webOverview, /isFadingOut=\{overviewCoach\.isFadingOut\}/);
  assert.match(webOverview, /onClick=\{overviewCoach\.summonCoach\}/);
  assert.match(webOverview, /coach=\{freePortalUi \? overviewCoach : null\}/);

  const webHero = fs.readFileSync(path.join(rootDir, 'client/src/components/WelcomeHero.jsx'), 'utf8');
  assert.match(webHero, /overflow-visible/);
  assert.match(webHero, /isDewSkillAccount\(\) && coach\?\.typedText/);
  assert.match(webHero, /isVisible=\{coach\.isBubbleVisible\}/);
  assert.match(webHero, /floating/);

  const webStage = fs.readFileSync(path.join(rootDir, 'client/src/components/student/dailyPractice/PathUnitStageHeader.jsx'), 'utf8');
  assert.match(webStage, /getStageCoachLine/);
  assert.match(webStage, /overflow-visible/);
  assert.match(webStage, /isVisible=\{stageCoach\.isBubbleVisible\}/);
  assert.match(webStage, /isFadingOut=\{stageCoach\.isFadingOut\}/);
  assert.match(webStage, /stageCoach\.summonCoach/);

  const mobileHome = fs.readFileSync(path.join(rootDir, 'thang-tin-hoc-mobile/src/screens/HomeScreen.tsx'), 'utf8');
  assert.match(mobileHome, /getStreakCoachLine/);
  assert.match(mobileHome, /overflow:\s*'visible'/);
  assert.match(mobileHome, /isVisible=\{overviewCoach\.isBubbleVisible\}/);
  assert.match(mobileHome, /onPress=\{overviewCoach\.summonCoach\}/);

  const mobileDp = fs.readFileSync(path.join(rootDir, 'thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx'), 'utf8');
  assert.match(mobileDp, /getStageCoachLine/);
  assert.match(mobileDp, /overflow:\s*'visible'/);
  assert.match(mobileDp, /isVisible=\{stageCoach\.isBubbleVisible\}/);
  assert.match(mobileDp, /onPress=\{stageCoach\.summonCoach\}/);

  // Auto-speak persists once + 10s auto-hide (9.7s fade, 10s hide) + floating z-30 glass bubble
  const webCoach = fs.readFileSync(path.join(rootDir, 'client/src/components/dewskill/DewMascotCoach.jsx'), 'utf8');
  assert.match(webCoach, /dew_coach_spoken_v1/);
  assert.match(webCoach, /localStorage\.setItem\(COACH_SPOKEN_STORAGE_KEY/);
  assert.match(webCoach, /hasCoachSpokenOnce\(persistKey\)/);
  assert.match(webCoach, /BUBBLE_FADE_MS = 4700/);
  assert.match(webCoach, /BUBBLE_HIDE_MS = 5000/);
  assert.match(webCoach, /right-\[calc\(100%\+10px\)\]/);
  assert.match(webCoach, /opacity-0 -translate-y-1 scale-95 pointer-events-none/);

  const mobileCoach = fs.readFileSync(path.join(rootDir, 'thang-tin-hoc-mobile/src/components/dewskill/DewMascotCoach.tsx'), 'utf8');
  const mobileSpokenStore = fs.readFileSync(path.join(rootDir, 'thang-tin-hoc-mobile/src/utils/coachSpokenStore.ts'), 'utf8');
  assert.match(mobileSpokenStore, /dew_coach_spoken_v1/);
  assert.match(mobileSpokenStore, /AsyncStorage\.getItem\(COACH_SPOKEN_STORAGE_KEY\)/);
  assert.match(mobileCoach, /ensureSpokenKeysHydrated/);
  assert.match(mobileCoach, /BUBBLE_FADE_MS = 4700/);
  assert.match(mobileCoach, /BUBBLE_HIDE_MS = 5000/);
  assert.match(mobileCoach, /right:\s*anchorWidth \+ 10/);
});

test('DewMascotCoachAvatar aligns talking mouth per mascot on Web and Mobile with skin mask', async () => {
  const { DEWSKILL_MASCOTS } = await import('../../client/src/constants/dewskillMascots.js');
  assert.equal(DEWSKILL_MASCOTS.length, 6);
  for (const m of DEWSKILL_MASCOTS) {
    assert.ok(m.mouth, `Missing mouth config for ${m.id}`);
    assert.ok(m.mouth.cx >= 35 && m.mouth.cx <= 55, `Invalid cx for ${m.id}`);
    assert.ok(m.mouth.cy >= 48 && m.mouth.cy <= 68, `Invalid cy for ${m.id}`);
    assert.ok(m.mouth.w >= 8 && m.mouth.w <= 18, `Invalid w for ${m.id}`);
    assert.ok(m.mouth.h >= 4 && m.mouth.h <= 12, `Invalid h for ${m.id}`);
    assert.match(m.mouth.skin, /^#[0-9A-F]{6}$/i, `Invalid skin hex for ${m.id}`);
  }

  const webCoach = fs.readFileSync(path.join(rootDir, 'client/src/components/dewskill/DewMascotCoach.jsx'), 'utf8');
  assert.match(webCoach, /left:\s*`\$\{mouth\.cx\}%`/);
  assert.match(webCoach, /top:\s*`\$\{mouth\.cy\}%`/);
  assert.match(webCoach, /translate\(-50%, -50%\)/);
  assert.doesNotMatch(webCoach, /left-1\/2 top-\[60%\]/);

  const webAnim = fs.readFileSync(path.join(rootDir, 'client/src/styles/dewskill-dewdrop.css'), 'utf8');
  const mouthKeyframes = webAnim.match(/@keyframes\s+dewCoachMouth\s*\{[\s\S]*?\n\}/);
  assert.ok(mouthKeyframes, 'Expected @keyframes dewCoachMouth block');
  assert.doesNotMatch(mouthKeyframes[0], /translate\(-50%/);

  const mobileMascots = fs.readFileSync(path.join(rootDir, 'thang-tin-hoc-mobile/src/constants/dewskillMascots.ts'), 'utf8');
  assert.equal((mobileMascots.match(/mouth:\s*\{/g) || []).length, 6);

  const mobileCoach = fs.readFileSync(path.join(rootDir, 'thang-tin-hoc-mobile/src/components/dewskill/DewMascotCoach.tsx'), 'utf8');
  assert.match(mobileCoach, /mouth\.cx \/ 100/);
  assert.match(mobileCoach, /mouth\.cy \/ 100/);
  assert.match(mobileCoach, /RadialGradient/);
});
