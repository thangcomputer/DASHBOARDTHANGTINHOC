'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('Store hygiene: .easignore excludes local binaries, env, tooling, and node_modules', () => {
  const easignore = read('thang-tin-hoc-mobile/.easignore');
  for (const entry of ['*.exe', '.env', '.claude/', 'node_modules/']) {
    assert.ok(easignore.includes(entry), `.easignore must exclude ${entry}`);
  }
});

test('Store config: app.json declares splash, all 4 iOS privacy manifest categories, Vietnamese permissions, and WebRTC camera', () => {
  const raw = read('thang-tin-hoc-mobile/app.json');
  const parsed = JSON.parse(raw);
  const expo = parsed.expo;

  assert.equal(expo.splash?.image, './assets/splash-icon.png');
  assert.equal(expo.splash?.backgroundColor, '#FFFFFF');

  const apiTypes = expo.ios?.privacyManifests?.NSPrivacyAccessedAPITypes || [];
  const reasonsByType = new Map(apiTypes.map((item) => [item.NSPrivacyAccessedAPIType, item.NSPrivacyAccessedAPITypeReasons]));
  assert.deepEqual(reasonsByType.get('NSPrivacyAccessedAPICategoryUserDefaults'), ['CA92.1']);
  assert.deepEqual(reasonsByType.get('NSPrivacyAccessedAPICategoryFileTimestamp'), ['C617.1']);
  assert.deepEqual(reasonsByType.get('NSPrivacyAccessedAPICategorySystemBootTime'), ['35F9.1']);
  assert.deepEqual(reasonsByType.get('NSPrivacyAccessedAPICategoryDiskSpace'), ['E174.1']);

  const infoPlist = expo.ios?.infoPlist || {};
  assert.equal(infoPlist.ITSAppUsesNonExemptEncryption, false);
  assert.equal(infoPlist.NSAppTransportSecurity?.NSAllowsArbitraryLoads, false);
  for (const key of [
    'NSCameraUsageDescription',
    'NSPhotoLibraryUsageDescription',
    'NSMicrophoneUsageDescription',
    'NSFaceIDUsageDescription',
  ]) {
    assert.equal(typeof infoPlist[key], 'string', `Missing ios.infoPlist.${key}`);
    assert.ok(infoPlist[key].trim().length > 10, `Empty ios.infoPlist.${key}`);
  }

  const webrtcPlugin = (expo.plugins || []).find((entry) => Array.isArray(entry) && entry[0] === '@config-plugins/react-native-webrtc');
  assert.ok(webrtcPlugin, 'Missing @config-plugins/react-native-webrtc plugin config');
  assert.ok(webrtcPlugin[1]?.microphonePermission, 'WebRTC plugin missing microphonePermission');
  assert.ok(webrtcPlugin[1]?.cameraPermission, 'WebRTC plugin missing cameraPermission');

  const notifPlugin = (expo.plugins || []).find((entry) => Array.isArray(entry) && entry[0] === 'expo-notifications');
  assert.ok(notifPlugin, 'Missing expo-notifications plugin config array');
  assert.equal(notifPlugin[1]?.icon, './assets/android-icon-monochrome.png');
  assert.equal(notifPlugin[1]?.color, '#C62828');

  const autoVerifyFilters = (expo.android?.intentFilters || []).filter((entry) => entry.autoVerify === true);
  assert.ok(autoVerifyFilters.length > 0, 'Missing autoVerify App Links intent filter');
  for (const filter of autoVerifyFilters) {
    for (const data of filter.data || []) {
      assert.equal(data.scheme, 'https', 'autoVerify intent filters must only contain https schemes');
    }
  }

  const configFn = require(path.join(ROOT, 'thang-tin-hoc-mobile/app.config.js'));
  const resolved = configFn({ config: expo });
  assert.equal(resolved.ios.bundleIdentifier, 'com.giasutinhoc24h.app');
  assert.equal(resolved.android.package, 'com.giasutinhoc24h.app');
  assert.equal(resolved.splash?.image, './assets/splash-icon.png');
  assert.equal(resolved.ios.privacyManifests.NSPrivacyAccessedAPITypes.length, 4);
});

test('Store assets: icon.png is 1024x1024 RGB without alpha channel', () => {
  const buf = fs.readFileSync(path.join(ROOT, 'thang-tin-hoc-mobile/assets/icon.png'));
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'icon.png must be a valid PNG');
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const colorType = buf.readUInt8(25);
  assert.equal(width, 1024);
  assert.equal(height, 1024);
  assert.equal(colorType, 2, 'Apple App Store icon must be RGB (no alpha channel)');
});

test('App startup: App.tsx checks fontError to avoid blank screen on font load failure', () => {
  const appTsx = read('thang-tin-hoc-mobile/App.tsx');
  assert.ok(appTsx.includes('fontError'));
  assert.ok(appTsx.includes('if (!fontsLoaded && !fontError) return null;'));

  const rnBridge = read('thang-tin-hoc-mobile/src/i18n/reactNativeTranslated.ts');
  assert.equal(rnBridge.includes("export * from 'react-native'"), false);
  assert.equal(rnBridge.includes("import * as RN from 'react-native'"), false);
  assert.ok(rnBridge.includes("export type * from 'react-native'"));
  const exportBlockMatch = rnBridge.match(/export\s*\{([\s\S]*?)\}\s*from\s*'react-native'/);
  assert.ok(exportBlockMatch, 'reactNativeTranslated.ts must explicitly re-export safe react-native APIs');
  assert.equal(exportBlockMatch[1].includes('PushNotificationIOS'), false);
  assert.equal(exportBlockMatch[1].includes('InteractionManager'), false);
});

test('Apple 1.2 UGC compliance: Feed supports blockChatUser/blockedAuthorIds and Terms include zero-tolerance 24h SLA', () => {
  const parity = read('thang-tin-hoc-mobile/src/screens/ParityScreens.tsx');
  assert.ok(parity.includes('blockedAuthorIds'));
  assert.ok(parity.includes('blockChatUser'));
  assert.ok(parity.includes('Chặn người dùng'));
  assert.ok(parity.includes('!isNativeCompanionMode() && item.priceInfo'));

  const legal = read('shared/legal/termsAndPrivacy.mjs');
  assert.ok(legal.includes('zero-tolerance'));
  assert.ok(legal.includes('24 giờ'));

  const publicPolicy = read('routes/publicPolicyRoutes.js');
  assert.ok(publicPolicy.includes('zero-tolerance'));
  assert.ok(publicPolicy.includes('24 giờ'));

  const login = read('thang-tin-hoc-mobile/src/screens/LoginScreen.tsx');
  assert.ok(login.includes('Bằng việc tạo tài khoản, bạn đồng ý với'));
  assert.ok(login.includes("navigation.navigate('LegalDocument', { tab: 'terms' })"));
  assert.ok(login.includes("navigation.navigate('LegalDocument', { tab: 'privacy' })"));
});

test('Companion defense-in-depth & clean user copy: ReferralRewardCard guarded and no EAS Update OTA / Metro Dev jargon', () => {
  const referralCard = read('thang-tin-hoc-mobile/src/components/ReferralRewardCard.tsx');
  assert.ok(referralCard.includes('isNativeCompanionMode()'));

  const featureScreens = read('thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx');
  assert.equal(featureScreens.includes('EAS Update OTA'), false);
  assert.ok(featureScreens.includes("isNativeCompanionMode() ? 'Xem quy định tài khoản và học liệu'"));
  assert.ok(featureScreens.includes("t('Lịch sử kích hoạt & khóa học', 'Course & Plan History')"));

  const ota = read('thang-tin-hoc-mobile/src/services/otaUpdates.ts');
  assert.equal(ota.includes('EAS Update OTA'), false);
  assert.equal(ota.includes('Metro Dev'), false);
});

test('IAP toggle readiness: app.config.js blocks/allows BILLING and screens switch sync vs restore wording', () => {
  const raw = read('thang-tin-hoc-mobile/app.json');
  const expo = JSON.parse(raw).expo;
  const configFn = require(path.join(ROOT, 'thang-tin-hoc-mobile/app.config.js'));
  const prev = process.env.EXPO_PUBLIC_NATIVE_IAP_ENABLED;
  try {
    process.env.EXPO_PUBLIC_NATIVE_IAP_ENABLED = 'false';
    const offCfg = configFn({ config: expo });
    assert.ok(
      offCfg.android.blockedPermissions.includes('com.android.vending.BILLING'),
      'Companion build must block com.android.vending.BILLING',
    );

    process.env.EXPO_PUBLIC_NATIVE_IAP_ENABLED = 'true';
    const onCfg = configFn({ config: expo });
    assert.equal(
      onCfg.android.blockedPermissions.includes('com.android.vending.BILLING'),
      false,
      'IAP-enabled build must allow com.android.vending.BILLING',
    );
  } finally {
    if (prev === undefined) delete process.env.EXPO_PUBLIC_NATIVE_IAP_ENABLED;
    else process.env.EXPO_PUBLIC_NATIVE_IAP_ENABLED = prev;
  }

  for (const rel of [
    'thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx',
    'thang-tin-hoc-mobile/src/screens/ParityScreens.tsx',
    'thang-tin-hoc-mobile/src/components/subscription/SubscriptionRenew.tsx',
  ]) {
    const src = read(rel);
    assert.ok(src.includes('Đồng bộ khóa học & quyền học'), `${rel} missing companion sync label`);
    assert.ok(src.includes('Khôi phục giao dịch mua'), `${rel} missing IAP restore label`);
  }

  const courses = read('thang-tin-hoc-mobile/src/screens/StudentCoursesScreen.tsx');
  assert.ok(courses.includes('Đồng bộ khóa học & quyền học'));
  assert.equal(courses.includes('Khôi phục giao dịch mua'), false);
});

test('Production polish: ErrorBoundary, native offline banner, call UX, deep links, preview env, and brand unification', () => {
  const errorBoundary = read('thang-tin-hoc-mobile/src/components/AppErrorBoundary.tsx');
  assert.ok(errorBoundary.includes('getDerivedStateFromError'));
  assert.ok(errorBoundary.includes('Thử lại'));

  const appTsx = read('thang-tin-hoc-mobile/App.tsx');
  assert.ok(appTsx.includes('<AppErrorBoundary>'));

  const apiClient = read('thang-tin-hoc-mobile/src/services/apiClient.ts');
  assert.ok(apiClient.includes('MOBILE_NETWORK_STATUS_EVENT'));
  assert.ok(apiClient.includes("https://dashboard.giasutinhoc24h.com"));

  const offlineBanner = read('thang-tin-hoc-mobile/src/components/OfflineBanner.tsx');
  assert.ok(offlineBanner.includes('MOBILE_NETWORK_STATUS_EVENT'));
  assert.ok(offlineBanner.includes('SOCKET_EVENTS.DISCONNECTED'));

  const callScreen = read('thang-tin-hoc-mobile/src/screens/CallScreen.tsx');
  assert.ok(callScreen.includes('useSafeAreaInsets'));
  assert.ok(callScreen.includes('formattedDuration'));
  assert.ok(callScreen.includes("endAction: { width: 68, height: 68, borderRadius: 34, backgroundColor: '#DC2626'"));

  const linking = read('thang-tin-hoc-mobile/src/navigation/linking.ts');
  assert.ok(linking.includes("host === 'assignments'"));
  assert.ok(linking.includes("host === 'feed'"));
  assert.ok(linking.includes("host === 'legal'"));
  assert.ok(linking.includes("screen: 'Messages'"));

  const rootNav = read('thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx');
  assert.equal(rootNav.includes('Linking.openURL(promoUrl)'), false);

  const eas = JSON.parse(read('thang-tin-hoc-mobile/eas.json'));
  assert.ok(String(eas.build.preview.env?.EXPO_PUBLIC_MOBILE_API_BASE_URL || '').startsWith('https://'));
  assert.equal(eas.build.preview.env?.EXPO_PUBLIC_NATIVE_IAP_ENABLED, 'false');
  assert.ok(String(eas.build.production.env?.EXPO_PUBLIC_MOBILE_API_BASE_URL || '').startsWith('https://'));
  assert.equal(eas.build.production.env?.EXPO_PUBLIC_NATIVE_IAP_ENABLED, 'false');
  assert.ok(eas.submit && typeof eas.submit.production === 'object', 'eas.json must define submit.production');

  for (const rel of [
    'thang-tin-hoc-mobile/src/screens/HomeScreen.tsx',
    'thang-tin-hoc-mobile/src/components/WelcomeHero.tsx',
    'thang-tin-hoc-mobile/src/components/ui.tsx',
    'thang-tin-hoc-mobile/src/screens/VideoLessonTabs.tsx',
    'thang-tin-hoc-mobile/src/screens/ParityScreens.tsx',
  ]) {
    const src = read(rel);
    assert.equal(src.includes('Thắng Tin Học'), false, `${rel} still contains old brand "Thắng Tin Học"`);
    assert.equal(src.includes('bài đăng demo'), false, `${rel} still contains "bài đăng demo"`);
  }

  const callHistory = read('thang-tin-hoc-mobile/src/screens/CallHistoryScreen.tsx');
  assert.ok(callHistory.includes('RefreshControl'));
});

test('Native video player: Hermes-safe watch guard source, HTTPS embed origin, and queued play onReady', () => {
  const src = read('thang-tin-hoc-mobile/src/screens/VideoPlayerFrame.native.tsx');
  assert.equal(src.includes('createVideoWatchGuard.toString()'), false);
  assert.ok(src.includes('https://dashboard.giasutinhoc24h.com'));
  assert.ok(src.includes('strict-origin-when-cross-origin'));
  assert.ok(src.includes('ytReady'));
  assert.ok(src.includes('desiredPlay'));
  assert.ok(src.includes('pageUnloading'));
  assert.ok(src.includes('pagehide'));
  assert.ok(src.includes('loadYouTubeApi'));
  assert.ok(src.includes("setPlayerError('')"));
  assert.ok(src.includes('code === -999'));
  assert.ok(src.includes('Thử tải lại'));
  assert.ok(src.includes('currentVolume'));
  assert.ok(src.includes('currentMuted'));
  assert.ok(src.includes('player.unMute();player.setVolume(n)'));
  assert.ok(src.includes("method:'setVolume'"));
  assert.ok(src.includes('volumeRef.current === 0 ? 50 : volumeRef.current'));

  const chromeSrc = read('thang-tin-hoc-mobile/src/components/dailyPractice/MobileLmsPlayerChrome.tsx');
  assert.ok(chromeSrc.includes('isIosSoftwareVolumeLocked'));
  assert.ok(chromeSrc.includes('canAdjustVolume'));
  assert.ok(chromeSrc.includes('roundIconBtnMuted'));
  assert.ok(chromeSrc.includes('pointerEvents="none" style={[styles.volumeThumb'));
  assert.ok(chromeSrc.includes('pointerEvents="none" style={[styles.progressThumb'));

  const match = src.match(/const VIDEO_WATCH_GUARD_SOURCE = `([\s\S]*?)`;/);
  assert.ok(match, 'Missing VIDEO_WATCH_GUARD_SOURCE template literal');
  const factory = new Function(`${match[1]}; return createVideoWatchGuard;`)();
  const guard = factory(1.25, 0, 0);

  // Advance normally while playing
  assert.equal(guard.tick(1, 10, true, true, false).seekTo, null);
  assert.equal(guard.tick(2, 10, true, true, false).seekTo, null);
  assert.equal(guard.getMaxPosition(), 2);
  assert.equal(guard.getWatchedSeconds(), 2);

  // Anti-seek clamps jumps beyond maxPosition + tolerance
  const blocked = guard.tick(8, 10, true, true, false);
  assert.equal(blocked.seekTo, 2);
  assert.equal(blocked.eligible, false);

  // Explicit allowPosition advances maxPosition
  assert.equal(guard.allowPosition(5), 5);
  assert.equal(guard.tick(6, 10, true, true, false).seekTo, null);
  assert.equal(guard.tick(7, 10, true, true, false).seekTo, null);
  assert.equal(guard.tick(8, 10, true, true, false).seekTo, null);
  assert.equal(guard.tick(9, 10, true, true, false).seekTo, null);
  assert.equal(guard.tick(10, 10, true, true, false).eligible, true);
});

test('Native FormData uploads: Expo SDK 58 bytes()-based FormDataPart across all 5 upload services', async () => {
  const helper = read('thang-tin-hoc-mobile/src/utils/mobileFormData.ts');
  assert.ok(helper.includes("import('expo-file-system')"));
  assert.ok(helper.includes('export async function appendMobileFormDataFile'));
  assert.ok(helper.includes('export function normalizeAvatarUploadMeta'));
  assert.ok(helper.includes('bytes: () =>'));
  assert.ok(helper.includes('cachedPromise'));
  assert.ok(helper.includes('file://${trimmed}'));

  const services = [
    'thang-tin-hoc-mobile/src/services/avatarApi.ts',
    'thang-tin-hoc-mobile/src/services/assignmentApi.ts',
    'thang-tin-hoc-mobile/src/services/certPrepApi.ts',
    'thang-tin-hoc-mobile/src/services/feedApi.ts',
    'thang-tin-hoc-mobile/src/services/messageApi.ts',
  ];
  for (const rel of services) {
    const src = read(rel);
    assert.ok(src.includes('appendMobileFormDataFile'), `${rel} must use appendMobileFormDataFile`);
    assert.equal(
      /uri:\s*[\w.]+\.uri,\s*name:[\w.\s]+\s*type:/s.test(src),
      false,
      `${rel} must not construct legacy raw { uri, name, type } FormData part`,
    );
  }

  const featureScreens = read('thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx');
  assert.ok(featureScreens.includes('normalizeAvatarUploadMeta'));

  // Behavioral check against Expo SDK 58's real convertFormDataAsync source
  const convertPath = 'thang-tin-hoc-mobile/node_modules/expo/build/winter/fetch/convertFormData.js';
  // Job backend trên CI không cài gói của app nên không có mã nguồn Expo để chạy thử.
  if (!fs.existsSync(path.join(ROOT, convertPath))) return;
  const convertRaw = read(convertPath)
    .replace(/^import\s+\{\s*blobToArrayBufferAsync\s*\}\s+from\s+['"][^'"]+['"];?\s*/m, '')
    .replace(/export\s+async\s+function\s+convertFormDataAsync/, 'async function convertFormDataAsync')
    .replace(/export\s+function\s+createBoundary/, 'function createBoundary')
    .replace(/export\s+function\s+joinUint8Arrays/, 'function joinUint8Arrays');
  const { convertFormDataAsync } = new Function(
    'blobToArrayBufferAsync',
    `${convertRaw}\nreturn { convertFormDataAsync };`,
  )((blob) => blob.arrayBuffer());

  const validFormData = {
    entries: () => [[
      'file',
      {
        name: 'avatar-1.jpg',
        type: 'image/jpeg',
        bytes: async () => new Uint8Array([0xff, 0xd8, 0xff]),
      },
    ]],
  };
  const converted = await convertFormDataAsync(validFormData, '----TestBoundary');
  const bodyText = new TextDecoder().decode(converted.body);
  assert.ok(bodyText.includes('filename="avatar-1.jpg"'));
  assert.ok(bodyText.includes('content-type: image/jpeg'));
  assert.ok(converted.body.includes(0xff) && converted.body.includes(0xd8));

  const legacyFormData = {
    entries: () => [[
      'file',
      { uri: 'file:///tmp/avatar.jpg', name: 'avatar.jpg', type: 'image/jpeg' },
    ]],
  };
  await assert.rejects(
    () => convertFormDataAsync(legacyFormData, '----TestBoundary'),
    /Unsupported FormDataPart implementation/,
  );
});

test('Mobile trial courses parity: persists trial courses, shows Học thử badges, scopes topics, and enforces freePreviewTopics cap', () => {
  const storage = read('thang-tin-hoc-mobile/src/utils/trialCoursesStorage.ts');
  for (const sym of [
    'export const GIASUTINHOC24H_TRIAL_COURSES_CHANGED_EVENT',
    'export async function addTrialCourseId',
    'export function mergeEnrolledAndTrialCourses',
    'export function extractCourseTopicIds',
    'export function resolveCourseScopedTopics',
  ]) {
    assert.ok(storage.includes(sym), `trialCoursesStorage.ts missing ${sym}`);
  }
  assert.match(storage, /resolveCourseTopics\(\s*course,\s*Array\.isArray\(allTopics\) \? allTopics : \[\],\s*\)/);
  assert.doesNotMatch(storage, /matched = allTopics;/, 'Owned courses must not inherit every topic when their mapping is empty');

  const coursesScreen = read('thang-tin-hoc-mobile/src/screens/StudentCoursesScreen.tsx');
  assert.ok(coursesScreen.includes('addTrialCourseId'));
  assert.ok(coursesScreen.includes('handleStartTrial'));
  assert.ok(coursesScreen.includes('courseId: cid'));

  const homeScreen = read('thang-tin-hoc-mobile/src/screens/HomeScreen.tsx');
  assert.ok(homeScreen.includes('mergeEnrolledAndTrialCourses'));
  assert.ok(homeScreen.includes('extractCourseTopicIds'));
  assert.ok(homeScreen.includes('dewTrialPill'));
  assert.ok(homeScreen.includes('Học thử'));

  const practiceScreen = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');
  assert.ok(practiceScreen.includes('mergeEnrolledAndTrialCourses'));
  assert.ok(practiceScreen.includes('resolveCourseScopedTopics'));
  assert.ok(practiceScreen.includes('courseScope.needsTopicMapping'));
  assert.ok(practiceScreen.includes('lockedTrialTopicIds'));
  assert.ok(practiceScreen.includes('handleLockedTrialTopicPress'));
  assert.equal(
    practiceScreen.includes('[...(chosen.topicIds || []), ...(chosen.dailyPracticeTopicIds || [])].map((v) => String(v))'),
    false,
    'DailyPracticeScreen must not stringify LinkedTopic objects into "[object Object]"',
  );
});

test('Mobile drag-and-drop: instant native scroll lock, floating ghost overlay, priority hit-testing, and full-row match DropZone', () => {
  const dragKit = read('thang-tin-hoc-mobile/src/components/dailyPractice/DragKit.tsx');
  assert.ok(dragKit.includes('setScrollLock(true)'));
  assert.ok(dragKit.includes('ghostLayer'));
  assert.ok(dragKit.includes('touch?.pageX'));
  assert.ok(dragKit.includes('priority'));
  assert.ok(dragKit.includes('SNAP_PADDING'));
  assert.ok(dragKit.includes('onLayout={handleLayout}'));

  const practiceScreen = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');
  assert.ok(practiceScreen.includes('setNativeProps?.({ scrollEnabled: !dragging })'));

  const questions = read('thang-tin-hoc-mobile/src/components/dailyPractice/Questions.tsx');
  assert.ok(questions.includes('priority={2}'));
  assert.ok(questions.includes('priority={0}'));
  assert.ok(questions.includes('dragLabel='));
  assert.ok(questions.includes('matchRowDrop'));
  assert.ok(questions.includes('Chạm để ghép vào đây'));
  assert.ok(questions.includes('Chạm để xếp vào đây'));
});

test('PracticeFinishOverlay replay: Làm lại ngay starts immediately without nested iOS Modal collision or bogus AI modal redirect', () => {
  const practiceScreen = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');
  assert.ok(practiceScreen.includes('runAfterFinishModalDismiss'));
  assert.ok(practiceScreen.includes('resolveReplayPick'));
  assert.ok(practiceScreen.includes('{stakePrompt && !session && !celebrating ? ('));
  assert.ok(practiceScreen.includes('{finishRematchOpen && summary && !celebrating ? ('));

  const replayMatch = practiceScreen.match(/const handleFinishReplay = \(\) => \{([\s\S]*?)\n  \};/);
  assert.ok(replayMatch, 'Missing handleFinishReplay');
  assert.equal(replayMatch[1].includes('openAiPackagesModal'), false);
  assert.equal(replayMatch[1].includes('setFinishRematchOpen(true)'), false);
  assert.ok(replayMatch[1].includes('void begin(replayPick)'));

  const overlay = read('thang-tin-hoc-mobile/src/components/dailyPractice/PracticeFinishOverlay.tsx');
  assert.ok(overlay.includes('bounces={false}'));
});

test('Practice session exit lock: disables iOS swipe-back gesture and intercepts beforeRemove/BackHandler with QuitConfirm', () => {
  const rootNav = read('thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx');
  assert.ok(rootNav.includes('gestureEnabled: !practiceSessionActive'));
  assert.ok(rootNav.includes('fullScreenGestureEnabled: false'));
  assert.ok(rootNav.includes('name="CertPrepPlayer" component={SyncedCertPrepPlayerScreen} options={{ gestureEnabled: false }}'));

  const practiceScreen = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');
  assert.ok(practiceScreen.includes('const opts = { gestureEnabled: !hasActiveSession };'));
  assert.ok(practiceScreen.includes("navigation.addListener('beforeRemove', handleBeforeRemove)"));
  assert.ok(practiceScreen.includes("BackHandler.addEventListener('hardwareBackPress'"));
  assert.ok(practiceScreen.includes('quitRequestSeq={quitRequestSeq}'));
});
