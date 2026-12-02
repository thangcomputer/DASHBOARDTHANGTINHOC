'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const rootDir = path.join(__dirname, '../..');
const read = (relPath) => fs.readFileSync(path.join(rootDir, relPath), 'utf8');

test('AudioVoiceFeedbackCard matches mobile sound/voice/haptics layout and options', () => {
  const card = read('client/src/components/AudioVoiceFeedbackCard.jsx');
  assert.ok(card.includes('ÂM THANH, GIỌNG ĐỌC &amp; RUNG PHẢN HỒI'));
  assert.ok(card.includes('Tên gọi:'));
  assert.ok(card.includes('Giọng đọc Hạt Nước'));
  assert.ok(card.includes('Miền Nam'));
  assert.ok(card.includes('Miền Bắc'));
  assert.ok(card.includes("label: 'Nữ'"));
  assert.ok(card.includes("label: 'Nam'"));
  assert.ok(card.includes('Rung phản hồi'));
  assert.ok(card.includes('Âm thanh thông báo'));
  assert.ok(card.includes('DEW_NOTIFICATION_SOUNDS'));
  assert.ok(card.includes('flex flex-col gap-2'), 'renders notification sounds as stacked pill list');
});

test('All Center and DewSkill profile/settings views mount AudioVoiceFeedbackCard unconditionally', () => {
  const studentProfile = read('client/src/components/student/StudentProfileTab.jsx');
  assert.ok(studentProfile.includes('<AudioVoiceFeedbackCard'), 'StudentProfileTab mounts AudioVoiceFeedbackCard');
  assert.ok(!studentProfile.includes('if (!isDewSkill) return undefined;\n    const syncPrefs'), 'StudentProfileTab does not gate audio prefs behind isDewSkill');
  assert.ok(!studentProfile.match(/ThemeModeCard[\s\S]{0,120}\{isDewSkill \?/), 'AudioVoiceFeedbackCard is not gated by isDewSkill in StudentProfileTab');

  const teacherProfile = read('client/src/components/teacher/TeacherProfileTab.jsx');
  assert.ok(teacherProfile.includes('<AudioVoiceFeedbackCard'), 'TeacherProfileTab mounts AudioVoiceFeedbackCard');

  const systemSettings = read('client/src/components/SystemSettingsTab.jsx');
  assert.ok(systemSettings.includes('<AudioVoiceFeedbackCard'), 'SystemSettingsTab admin account tab mounts AudioVoiceFeedbackCard');

  const mobileProfile = read('thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx');
  assert.ok(!mobileProfile.includes('const isDewProfile'), 'Mobile ProfileScreen must not gate sound/voice card behind isDewProfile');
  assert.ok(mobileProfile.includes('ÂM THANH, GIỌNG ĐỌC &amp; RUNG PHẢN HỒI'));
});

test('Droplet sound, haptics, and mascot voice playback work for Center accounts on Web & Mobile', () => {
  const webSound = read('client/src/utils/sound.js');
  assert.ok(webSound.includes('isHapticsEnabled'), 'Web sound triggerHaptic respects isHapticsEnabled');
  assert.ok(webSound.includes('triggerDewHaptic'), 'Web triggerHaptic delegates cleanly to triggerDewHaptic');
  assert.ok(!webSound.includes('HAPTIC_PATTERNS'), 'Removed duplicate HAPTIC_PATTERNS literal keys from sound.js');
  assert.ok(!webSound.includes('if (isSoundMuted() || !isHapticsEnabled()'), 'Haptic toggle works independently from sound mute');
  assert.ok(!webSound.includes('playAlertFile(MESSAGE_SOUND_URL'), 'Web playMessageSound uses selected droplet chime uniformly');
  assert.ok(!webSound.includes('playAlertFile(NOTIFICATION_SOUND_URL'), 'Web playNotifySound uses selected droplet chime uniformly');

  const webCard = read('client/src/components/AudioVoiceFeedbackCard.jsx');
  assert.ok(webCard.includes('setSoundMuted(false)'), 'AudioVoiceFeedbackCard unmutes Web chimes when enabling notification sound');

  const mobileProfile = read('thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx');
  assert.ok(mobileProfile.includes('setMobileSoundEnabled(saved)'), 'Mobile notification toggle syncs with MobileSoundEffects');

  const webLayout = read('client/src/components/DashboardLayout.jsx');
  assert.ok(!webLayout.match(/if \(!isFreePortalStudent\)[\s\S]{0,120}playDewNotificationSound/), 'DashboardLayout plays droplet chime for Center accounts too');

  const webPractice = read('client/src/components/student/dailyPractice/DailyPracticePage.jsx');
  assert.ok(!webPractice.includes('if (!isDewSkill) return undefined;\n    resetRecentMascotLines'), 'DailyPracticePage initializes mascot voice for Center students');

  const mobileSoundFx = read('thang-tin-hoc-mobile/src/components/MobileSoundEffects.tsx');
  assert.ok(!mobileSoundFx.includes('isFreePortalMenu'), 'MobileSoundEffects plays droplet chime for Center accounts too');

  const rootNav = read('thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx');
  assert.ok(!rootNav.includes('fromServer && isDewUser'), 'RootNavigator triggers droplet chime on unread notifications for all accounts');

  const mobilePractice = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');
  assert.ok(!mobilePractice.includes('if (!isDewSkillPlay) return undefined;\n    void refreshUser'), 'DailyPracticeScreen initializes mascot voice for Center students');
});

test('Strict TTS region and gender isolation across backend, web, and mobile', () => {
  const ttsRoute = read('routes/ttsRoutes.js');
  assert.ok(ttsRoute.includes("TTS_VERSION = 'v8'"), 'Backend TTS cache bumped to v8 to flush old polluted WAVs');
  assert.ok(ttsRoute.includes("'v7'") && ttsRoute.includes('LEGACY_CACHE_VERSIONS'), 'Legacy v7 WAVs are cleaned up');
  assert.ok(!ttsRoute.includes('gemini-3.8-flash-tts') && !ttsRoute.includes('gemini-3.8-flash-lite-tts'), 'Removed non-region-aware gemini-3.8 TTS models');
  assert.ok(ttsRoute.includes('if (!result && lang === \'en\')'), 'Vietnamese never falls back to Google Translate Northern Female TTS');
  assert.ok(ttsRoute.includes("'X-TTS-Region'") && ttsRoute.includes("'X-TTS-Gender'"), 'Backend exposes X-TTS-Region and X-TTS-Gender headers');

  const webVoice = read('client/src/utils/dewMascotVoice.js');
  assert.ok(webVoice.includes("TTS_API_VERSION = '8'"), 'Web TTS cache bumped to v8');
  assert.ok(webVoice.includes("res.headers.get('X-TTS-Region')") && webVoice.includes("res.headers.get('X-TTS-Gender')"), 'Web validates TTS region/gender headers');
  assert.ok(webVoice.includes("isSelectionStillValid() && normalizedLang === 'en'"), 'Web never uses browser speechSynthesis fallback for Vietnamese');

  const mobileVoice = read('thang-tin-hoc-mobile/src/utils/dewMascotVoice.ts');
  assert.ok(mobileVoice.includes("TTS_API_VERSION = '8'"), 'Mobile TTS cache bumped to v8');
  assert.ok(mobileVoice.includes("res.headers.get('X-TTS-Region')") && mobileVoice.includes("res.headers.get('X-TTS-Gender')"), 'Mobile validates TTS region/gender headers');
});
