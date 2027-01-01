'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');

test('mobile foreground notifications and incoming calls play enabled sound effects', () => {
  const soundEffects = fs.readFileSync(
    path.join(ROOT, 'thang-tin-hoc-mobile/src/components/MobileSoundEffects.tsx'),
    'utf8',
  );
  const navigator = fs.readFileSync(
    path.join(ROOT, 'thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx'),
    'utf8',
  );
  const callScreen = fs.readFileSync(
    path.join(ROOT, 'thang-tin-hoc-mobile/src/screens/CallScreen.tsx'),
    'utf8',
  );
  const callRingback = fs.readFileSync(
    path.join(ROOT, 'thang-tin-hoc-mobile/src/components/CallRingback.tsx'),
    'utf8',
  );

  assert.ok(soundEffects.includes("DeviceEventEmitter.addListener(SOCKET_EVENTS.NOTIFICATION"));
  assert.ok(soundEffects.includes("DeviceEventEmitter.addListener(SOCKET_EVENTS.MESSAGE_RECEIVED"));
  assert.ok(soundEffects.includes("require('../assets/audio/incoming-call-ringtone.wav')"));
  assert.ok(soundEffects.includes('player.loop = true') || soundEffects.includes('ringtonePlayer.loop = true'));
  assert.ok(soundEffects.includes("getMobileSoundEnabled()"));
  assert.ok(soundEffects.includes('if (soundEnabled !== true || !incomingCall || !appIsActive)'));
  assert.ok(soundEffects.includes('if (!appIsActive) return;'));
  assert.ok(navigator.includes('<MobileSoundEffects incomingCall={Boolean(incomingCall)} />'));
  assert.ok(callScreen.includes("useState(direction === 'outgoing')"));
  assert.ok(callScreen.includes('setRingbackActive(false)'));
  assert.ok(callScreen.includes('<CallRingback active={ringbackActive && direction === \'outgoing\''));
  assert.ok(callRingback.includes('setInterval(playPattern, 4500)'));
});

test('web and mobile share the same loud, original incoming-call ringtone', () => {
  const mobile = fs.readFileSync(path.join(ROOT, 'thang-tin-hoc-mobile/src/assets/audio/incoming-call-ringtone.wav'));
  const web = fs.readFileSync(path.join(ROOT, 'client/public/audio/incoming-call-ringtone.wav'));
  const webCall = fs.readFileSync(path.join(ROOT, 'client/src/components/WebCallManager.jsx'), 'utf8');
  assert.ok(mobile.equals(web));
  assert.ok(webCall.includes("new Audio('/audio/incoming-call-ringtone.wav')"));

  let sum = 0;
  const count = (mobile.length - 44) / 2;
  for (let i = 0; i < count; i += 1) sum += (mobile.readInt16LE(44 + i * 2) / 32768) ** 2;
  const loudness = 20 * Math.log10(Math.sqrt(sum / count));
  assert.ok(loudness > -11, `ringtone too quiet: ${loudness.toFixed(1)} dBFS`);
});
