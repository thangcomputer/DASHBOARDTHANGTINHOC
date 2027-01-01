import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHapticGate } from '../../shared/feedback/hapticGate.mjs';
import { normalizeEffectVolume } from '../../shared/feedback/effectVolume.mjs';

// Job backend trên CI không cài gói của client: bài cần postcss được ghi là bỏ qua.
const postcss = await import('../../client/node_modules/postcss/lib/postcss.mjs').then((m) => m.default, () => null);

const read = (file) => fs.readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

function gate() {
  const fired = [];
  const queue = [];
  let time = 1000;
  const request = createHapticGate((type) => fired.push(type), {
    now: () => time,
    defer: (run) => queue.push(run),
  });
  return {
    fired,
    request,
    settle: () => queue.splice(0).forEach((run) => run()),
    wait: (ms) => { time += ms; },
  };
}

test('một câu trả lời được nhiều nơi gọi rung chỉ rung một lần, giữ kiểu mạnh nhất', () => {
  const g = gate();
  g.request('correct');
  g.request('combo');
  g.request('tap');
  g.settle();
  assert.deepEqual(g.fired, ['combo']);

  g.wait(40);
  g.request('correct');
  g.settle();
  assert.deepEqual(g.fired, ['combo'], 'lần gọi trễ của cùng thao tác bị bỏ');
});

test('thao tác kế tiếp vẫn rung, và kết quả mạnh hơn không bị cú chạm trước đó nuốt mất', () => {
  const g = gate();
  g.request('tap');
  g.settle();
  g.wait(30);
  g.request('wrong');
  g.settle();
  g.wait(500);
  g.request('tap');
  g.settle();
  assert.deepEqual(g.fired, ['tap', 'wrong', 'tap']);
});

test('âm lượng mặc định 100% và luôn nằm trong 0–100', () => {
  assert.equal(normalizeEffectVolume(null), 100);
  assert.equal(normalizeEffectVolume('abc'), 100);
  assert.equal(normalizeEffectVolume('25'), 25);
  assert.equal(normalizeEffectVolume(-5), 0);
  assert.equal(normalizeEffectVolume(300), 100);
});

test('web: âm lượng nhân vào đầu ra chung và đổi ngay khi đang phát', async () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
  const gains = [];
  globalThis.window = {
    dispatchEvent() {},
    AudioContext: class {
      state = 'running';
      destination = {};
      createGain() { const node = { gain: { value: 1 }, connect() {} }; gains.push(node); return node; }
    },
  };
  const engine = await import('../../client/src/utils/audioEngine.js');
  const ctx = engine.getAudioContext({ requireGesture: false });
  const output = engine.getEffectOutput(ctx);
  assert.equal(output.gain.value, 1);
  engine.setEffectVolume(25);
  assert.equal(output.gain.value, 0.25);
  assert.equal(engine.getEffectOutput(ctx), output);
  assert.equal(gains.length, 1);
  delete globalThis.window;
  delete globalThis.localStorage;
});

test('web: lệnh rung và AudioContext của hiệu ứng chỉ nằm ở một nơi', () => {
  assert.doesNotMatch(read('client/src/utils/dewSound.js'), /navigator\.vibrate|new AudioCtor|AudioContext\)/);
  assert.doesNotMatch(read('client/src/utils/sound.js'), /navigator\.vibrate|window\.AudioContext/);
  assert.doesNotMatch(read('client/src/utils/dewNotificationSounds.js'), /window\.AudioContext/);
  assert.match(read('client/src/utils/dewHaptics.js'), /createHapticGate\(fireHaptic\)/);
});

test('web: công tắc giảm chuyển động dùng lại mọi luật prefers-reduced-motion', { skip: !postcss && 'chưa cài gói của client' }, async () => {
  const { default: config } = await import('../../client/postcss.config.js');
  const plugin = config.plugins.at(-1);
  const { css } = await postcss([plugin]).process(
    '@media (prefers-reduced-motion: reduce){html{scroll-behavior:auto}.a,.b{animation:none}[data-theme="x"] .c{opacity:1}}',
    { from: undefined },
  );
  assert.match(css, /html\[data-reduce-motion='true'\]\{scroll-behavior:auto\}/);
  assert.match(css, /html\[data-reduce-motion='true'\] \.a,\s*html\[data-reduce-motion='true'\] \.b\{animation:none\}/);
  assert.match(css, /html\[data-reduce-motion='true'\]\[data-theme="x"\] \.c/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/, 'luật theo thiết bị vẫn còn');
});

test('app: tắt âm vẫn rung, âm lượng áp dụng cho hiệu ứng', () => {
  const src = read('thang-tin-hoc-mobile/src/components/dailyPractice/useGameSounds.ts');
  assert.ok(src.indexOf("triggerMobileHaptic('success')") < src.indexOf('if (!enabledRef.current) return;'));
  assert.match(src, /player\.volume = getEffectGain\(\)/);
  assert.doesNotMatch(src, /Vibration/);
  assert.match(read('thang-tin-hoc-mobile/src/utils/dewHaptics.ts'), /createHapticGate\(fireHaptic\)/);
});

test('app: tắt âm thông báo không tắt luôn âm chung nhưng thông báo đẩy vẫn im', () => {
  const profile = read('thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx');
  assert.match(profile, /if \(saved\) \{\s*void setMobileSoundEnabled\(saved\)/);
  assert.match(read('thang-tin-hoc-mobile/src/services/mobilePushNotifications.ts'), /return soundEnabled && notification\.enabled;/);
});

test('app: Animated và Modal dùng chung đi qua cài đặt giảm chuyển động', () => {
  const wrapper = read('thang-tin-hoc-mobile/src/i18n/reactNativeTranslated.ts');
  assert.match(wrapper, /\.\.\.RNAnimated,\s*\.\.\.motionAwareAnimated,/);
  assert.match(wrapper, /reducedMotion && props\.animationType === 'slide'/);
  assert.match(read('thang-tin-hoc-mobile/metro.config.js'), /'Modal'/);
});

test('chạm là nộp đáp án: không rung lúc chạm, chỉ rung khi có kết quả (web và app)', () => {
  const web = 'client/src/components/student/dailyPractice/';
  assert.match(read(`${web}MultipleChoiceCard.jsx`), /gameSounds\.submitTap\(\);\s*onSubmit/);
  assert.match(read(`${web}Questions.jsx`), /gameSounds\.submitTap\(\);\s*onSubmit\(\{ value \}\)/);
  const app = read('thang-tin-hoc-mobile/src/components/dailyPractice/Questions.tsx');
  assert.equal(app.match(/play\('submitTap'\);\s*onSubmit/g)?.length, 2);
  assert.doesNotMatch(
    read('thang-tin-hoc-mobile/src/components/dailyPractice/useGameSounds.ts'),
    /'(submitTap|lightning)'[^\n]*triggerMobileHaptic/,
  );
  assert.match(read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx'), /haptic=\{false\}\s*disabled=\{!pending \|\| busy\}/);
});
