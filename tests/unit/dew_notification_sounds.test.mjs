import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

function createMockAudioEnv() {
  const storage = new Map();
  const events = [];
  const oscillators = [];
  let resumed = 0;

  globalThis.localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
    clear: () => storage.clear(),
  };

  class MockAudioContext {
    constructor() {
      this.state = 'suspended';
      this.currentTime = 1.0;
      this.destination = {};
    }
    resume() {
      resumed += 1;
      this.state = 'running';
      return Promise.resolve();
    }
    createOscillator() {
      const rec = {
        type: '',
        freqCalls: [],
        startedAt: null,
        stoppedAt: null,
        frequency: {
          setValueAtTime: (val, t) => rec.freqCalls.push(['set', val, t]),
          exponentialRampToValueAtTime: (val, t) => rec.freqCalls.push(['exp', val, t]),
        },
        connect: () => {},
        start: (t) => { rec.startedAt = t; },
        stop: (t) => { rec.stoppedAt = t; },
      };
      oscillators.push(rec);
      return rec;
    }
    createGain() {
      return {
        gain: {
          setValueAtTime: () => {},
          linearRampToValueAtTime: () => {},
          exponentialRampToValueAtTime: () => {},
        },
        connect: () => {},
      };
    }
  }

  globalThis.CustomEvent = class MockCustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  };
  globalThis.window = {
    AudioContext: MockAudioContext,
    dispatchEvent: (ev) => events.push(ev),
  };

  return {
    storage,
    events,
    oscillators,
    getResumed: () => resumed,
  };
}

test('DEW_NOTIFICATION_SOUNDS exports 3 water droplet presets with dew_double default', async () => {
  const mod = await import('../../client/src/utils/dewNotificationSounds.js');
  assert.equal(mod.DEW_NOTIFICATION_SOUNDS.length, 3);
  assert.deepEqual(
    mod.DEW_NOTIFICATION_SOUNDS.map((s) => [s.id, s.name]),
    [
      ['dew_pure', 'Giọt Sương Mai'],
      ['dew_double', 'Giọt Nước Kép'],
      ['dew_crystal', 'Bong Bóng Pha Lê'],
    ],
  );
  assert.equal(mod.DEFAULT_DEW_NOTIF_SOUND_ID, 'dew_double');
});

test('localStorage persistence, toggle, suspended AudioContext auto-resume, and pitch-sweep synthesis', async () => {
  const env = createMockAudioEnv();
  const mod = await import(`../../client/src/utils/dewNotificationSounds.js?case=${Date.now()}`);

  assert.equal(mod.getSelectedNotifSoundId(), 'dew_double');
  assert.equal(mod.isNotifSoundEnabled(), true);

  mod.setSelectedNotifSoundId('dew_crystal');
  assert.equal(mod.getSelectedNotifSoundId(), 'dew_crystal');
  assert.equal(env.storage.get('dew_notif_sound_id'), 'dew_crystal');

  // Auto-play disabled when toggled off, but overrideId preview still plays
  mod.setNotifSoundEnabled(false);
  assert.equal(mod.isNotifSoundEnabled(), false);
  assert.equal(mod.playDewNotificationSound(), false);
  assert.equal(env.oscillators.length, 0);

  // Preview dew_pure (480 -> 1150) resumes suspended context and schedules 1 sine sweep
  assert.equal(mod.playDewNotificationSound('dew_pure'), true);
  await Promise.resolve();
  assert.equal(env.getResumed(), 1);
  assert.equal(env.oscillators.length, 1);
  assert.equal(env.oscillators[0].type, 'sine');
  assert.equal(env.oscillators[0].freqCalls[0][1], 480);
  assert.equal(env.oscillators[0].freqCalls[1][1], 1150);

  // Preview dew_double schedules 2 sine sweeps (520->1080 and 680->1420)
  env.oscillators.length = 0;
  assert.equal(mod.playDewNotificationSound('dew_double'), true);
  assert.equal(env.oscillators.length, 2);
  assert.equal(env.oscillators[0].freqCalls[0][1], 520);
  assert.equal(env.oscillators[0].freqCalls[1][1], 1080);
  assert.equal(env.oscillators[1].freqCalls[0][1], 680);
  assert.equal(env.oscillators[1].freqCalls[1][1], 1420);

  // Preview dew_crystal schedules droplet (580->1380) + crystal harmonic (1760Hz A6)
  env.oscillators.length = 0;
  assert.equal(mod.playDewNotificationSound('dew_crystal'), true);
  assert.equal(env.oscillators.length, 2);
  assert.equal(env.oscillators[0].freqCalls[0][1], 580);
  assert.equal(env.oscillators[0].freqCalls[1][1], 1380);
  assert.equal(env.oscillators[1].freqCalls[0][1], 1760);
});

test('Mobile native WAV assets exist and sound.js keeps Center accounts isolated', () => {
  for (const name of ['dew-pure.wav', 'dew-double.wav', 'dew-crystal.wav']) {
    const wavPath = path.join(rootDir, 'thang-tin-hoc-mobile', 'src', 'assets', 'audio', name);
    assert.ok(fs.existsSync(wavPath), `Missing mobile WAV asset: ${name}`);
    assert.ok(fs.statSync(wavPath).size > 8000, `WAV asset too small: ${name}`);
  }

  const webSoundSrc = fs.readFileSync(path.join(rootDir, 'client', 'src', 'utils', 'sound.js'), 'utf8');
  assert.match(webSoundSrc, /isDewSkillAccount\(\)/, 'Web sound.js must gate DewSkill droplet sound strictly on isDewSkillAccount()');
  assert.match(webSoundSrc, /\/audio\/message\.wav/, 'Center message.wav must remain intact');
  assert.match(webSoundSrc, /\/audio\/notification\.wav/, 'Center notification.wav must remain intact');

  const mobileSoundSrc = fs.readFileSync(path.join(rootDir, 'thang-tin-hoc-mobile', 'src', 'components', 'MobileSoundEffects.tsx'), 'utf8');
  assert.match(mobileSoundSrc, /isFreePortalMenu\(user\)/, 'MobileSoundEffects must gate DewSkill droplet sound on isFreePortalMenu(user)');
  assert.match(mobileSoundSrc, /assets\/audio\/message\.wav/, 'Center mobile message.wav must remain intact');
  assert.match(mobileSoundSrc, /assets\/audio\/notification\.wav/, 'Center mobile notification.wav must remain intact');
});
