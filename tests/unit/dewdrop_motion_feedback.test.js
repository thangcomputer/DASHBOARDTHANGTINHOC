const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const readClient = (rel) => fs.readFileSync(path.join(ROOT, 'client/src', rel), 'utf8');

test('dewskill-dewdrop.css defines all Dewdrop Motion keyframes scoped to [data-theme="dewskill"] with reduced-motion fallback', () => {
  const css = readClient('styles/dewskill-dewdrop.css');

  for (const kf of [
    '@keyframes dew-pop',
    '@keyframes dew-shake',
    '@keyframes dew-ripple',
    '@keyframes dew-float-xp',
    '@keyframes dew-drop-xp',
    '@keyframes dew-splash-particle',
    '@keyframes dew-backdrop-in',
    '@keyframes dew-modal-in',
    '@keyframes dew-sheet-up',
    '@keyframes dew-toast-in',
    '@keyframes dew-star-pop',
    '@keyframes dew-mascot-happy',
  ]) {
    assert.ok(css.includes(kf), `Missing ${kf} in dewskill-dewdrop.css`);
  }

  for (const selector of [
    '[data-theme="dewskill"] .dew-animate-pop',
    '[data-theme="dewskill"] .dew-animate-shake',
    '[data-theme="dewskill"] .dew-ripple-ring',
    '[data-theme="dewskill"] .dew-splash-dot',
    '[data-theme="dewskill"] .dew-float-xp',
    '[data-theme="dewskill"] .dew-drop-xp',
    '[data-theme="dewskill"] .dew-backdrop-in',
    '[data-theme="dewskill"] .dew-modal-in',
    '[data-theme="dewskill"] .dew-sheet-up',
    '[data-theme="dewskill"] .dew-toast',
    '[data-theme="dewskill"] .dew-star-bounce',
    '[data-theme="dewskill"] .dew-mascot-happy',
    '[data-theme="dewskill"] .dew-water-rise',
  ]) {
    assert.ok(css.includes(selector), `Missing scoped selector ${selector}`);
  }

  assert.ok(css.includes('@media (prefers-reduced-motion: reduce)'), 'Must disable heavy motion when prefers-reduced-motion is active');
});

test('sound.js configures haptic patterns and delegates DewSkill feedback strictly to dewSound.js', () => {
  const soundSrc = readClient('utils/sound.js');
  assert.match(soundSrc, /if \(saved === null\) return false;/);
  assert.match(soundSrc, /isDewSkillAccount\(\)/);
  assert.match(soundSrc, /dewSound\.(tap|correct|wrong|complete)/);

  const dewSoundSrc = readClient('utils/dewSound.js');
  assert.match(dewSoundSrc, /navigator\.vibrate/);
  assert.match(dewSoundSrc, /dewskill_sound_muted/);
  assert.match(dewSoundSrc, /isDewSkillAccount\(\)/);
  assert.match(dewSoundSrc, /dewAudioCtx\.state === 'suspended'/);
  assert.match(dewSoundSrc, /dewAudioCtx\.resume\(/);
  assert.match(dewSoundSrc, /fromHz:\s*520.*toHz:\s*780.*0\.075/);
  assert.match(dewSoundSrc, /fromHz:\s*380.*toHz:\s*660.*0\.11/);
  assert.match(dewSoundSrc, /523.*659.*784.*1046/s);
  assert.match(dewSoundSrc, /310.*240.*185.*triangle/s);
  assert.match(dewSoundSrc, /\[523,\s*659,\s*784,\s*1046\]/);
  assert.match(dewSoundSrc, /0\.09/);
  assert.match(dewSoundSrc, /vibrateDew\(35\)/);
  assert.match(dewSoundSrc, /vibrateDew\(\[30,\s*40,\s*30\]\)/);
});

test('DewFeedbackFx exports pure-CSS 6-particle splash, ripple ring, and floating XP gain/loss pills isolated to DewSkill', () => {
  const fxSrc = readClient('components/student/dailyPractice/DewFeedbackFx.jsx');
  assert.match(fxSrc, /export function DewRippleRing/);
  assert.match(fxSrc, /export function DewSplashParticles/);
  assert.match(fxSrc, /export function DewXpDeltaBadge/);
  assert.match(fxSrc, /!isDewSkillAccount\(\)/);
  assert.match(fxSrc, /dew-ripple-ring/);
  assert.match(fxSrc, /dew-splash-dot/);
  assert.match(fxSrc, /dew-float-xp/);
  assert.match(fxSrc, /dew-drop-xp/);
  assert.match(fxSrc, /useReducedMotion/);

  const idMatches = fxSrc.match(/id:\s*[0-5]/g) || [];
  assert.ok(idMatches.length >= 12, 'Expected 6 particles for answer splash and 6 for completion dome');
});

test('Answer cards, feedback banner, top bar, and DailyPracticePage wire correct/wrong Dewdrop effects', () => {
  const mcq = readClient('components/student/dailyPractice/MultipleChoiceCard.jsx');
  assert.match(mcq, /dew-animate-pop/);
  assert.match(mcq, /dew-animate-shake/);
  assert.match(mcq, /DewRippleRing/);
  assert.match(mcq, /DewSplashParticles/);
  assert.match(mcq, /DewXpDeltaBadge/);

  const questions = readClient('components/student/dailyPractice/Questions.jsx');
  assert.match(questions, /dew-animate-pop/);
  assert.match(questions, /dew-animate-shake/);
  assert.match(questions, /DewSplashParticles/);

  const banner = readClient('components/student/dailyPractice/AnswerFeedbackBanner.jsx');
  assert.match(banner, /dew-sheet-up/);
  assert.match(banner, /dew-mascot-happy/);
  assert.match(banner, /Chưa chính xác/);
  assert.match(banner, /Chính xác!/);

  const topBar = readClient('components/student/dailyPractice/PracticeTopBar.jsx');
  assert.match(topBar, /dew-animate-pop/);
  assert.match(topBar, /transition-all duration-500 ease-out/);

  const heroBar = readClient('components/student/dailyPractice/DailyPracticeHero.jsx');
  assert.match(heroBar, /SoundToggleButton/);

  const sidebar = readClient('components/AppSidebar.jsx');
  assert.match(sidebar, /setDewSoundMuted/);
  assert.match(sidebar, /DEWSKILL_SOUND_MUTE_EVENT/);

  const css = readClient('styles/dewskill-dewdrop.css');
  assert.match(css, /height 800ms cubic-bezier\(0\.22, 1, 0\.36, 1\)/);

  const dpPage = readClient('components/student/dailyPractice/DailyPracticePage.jsx');
  assert.match(dpPage, /buildDewCelebrationQueue/);
  assert.match(dpPage, /Đã lưu tiến độ/);

  const pathView = readClient('components/student/dailyPractice/PathView.jsx');
  assert.match(pathView, /Đã mở khóa Chặng/);

  const streakModal = readClient('components/student/dailyPractice/StreakCelebrationModal.jsx');
  assert.match(streakModal, /Giữ vững chuỗi ngày!/);

  const stageModal = readClient('components/student/dailyPractice/StageUnlockBadgeModal.jsx');
  assert.match(stageModal, /Giữ vững chuỗi/);
});

test('Modals, swipeable mobile Bottom Sheet, DewSkill .dew-toast, and smooth droplet water rise are wired', () => {
  for (const rel of [
    'components/student/dailyPractice/PracticeReadyModal.jsx',
    'components/student/dailyPractice/ExitPracticeWarningModal.jsx',
    'components/student/courses/CourseEnrollmentModal.jsx',
    'components/ai/AIOutOfQuotaModal.jsx',
    'components/student/dailyPractice/WelcomeBackModal.jsx',
  ]) {
    const src = readClient(rel);
    assert.match(src, /dew-backdrop-in/, `${rel} must fade backdrop with dew-backdrop-in`);
    assert.match(src, /dew-modal-in/, `${rel} must spring modal with dew-modal-in`);
  }

  for (const rel of [
    'components/student/dailyPractice/StageNodePopover.jsx',
    'components/student/dailyPractice/PracticeReadyModal.jsx',
    'components/student/dailyPractice/ExitPracticeWarningModal.jsx',
    'components/student/courses/CourseEnrollmentModal.jsx',
    'components/ai/AIOutOfQuotaModal.jsx',
  ]) {
    assert.match(readClient(rel), /dewSound\.popup\(/, `${rel} must trigger dewSound.popup()`);
  }

  const completion = readClient('components/student/dailyPractice/PracticeCompletionModal.jsx');
  assert.match(completion, /dew-modal-in/);
  assert.match(completion, /dew-star-bounce/);
  assert.match(completion, /delay-100/);
  assert.match(completion, /delay-250/);
  assert.match(completion, /delay-400/);
  assert.match(completion, /DewSplashParticles/);

  const enrollModal = readClient('components/student/courses/CourseEnrollmentModal.jsx');
  assert.match(enrollModal, /Đã sao chép mã/);

  const popover = readClient('components/student/dailyPractice/StageNodePopover.jsx');
  assert.match(popover, /dew-sheet-up/);
  assert.match(popover, /onTouchStart/);
  assert.match(popover, /onTouchMove/);
  assert.match(popover, /onTouchEnd/);

  const toastSrc = readClient('utils/toast.jsx');
  assert.match(toastSrc, /isDewSkillAccount/);
  assert.match(toastSrc, /dew-toast/);
  assert.match(toastSrc, /2500/);

  const stepper = readClient('components/student/dailyPractice/DewdropStageStepper.jsx');
  assert.match(stepper, /useWaterRiseProgress/);
  assert.match(stepper, /dew-water-rise/);
  assert.match(stepper, /dew-water-bob/);
  assert.match(stepper, /duration-\[800ms\]/);
});
