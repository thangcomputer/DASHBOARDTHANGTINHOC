import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { DeviceEventEmitter, Platform } from 'react-native';
import { getEffectGain } from '../services/soundPreferences';

export const DEW_NOTIF_SOUND_ID_KEY = 'dew_notif_sound_id';
export const DEW_NOTIF_SOUND_ENABLED_KEY = 'dew_notif_sound_enabled';
export const DEW_NOTIF_SOUND_CHANGED_EVENT = 'dew:notif-sound-changed';
export const DEFAULT_DEW_NOTIF_SOUND_ID: DewNotificationSoundId = 'dew_double';

export type DewNotificationSoundId = 'dew_pure' | 'dew_double' | 'dew_crystal';

export interface DewNotificationSoundOption {
  id: DewNotificationSoundId;
  name: string;
  description: string;
  isDefault: boolean;
}

export const DEW_NOTIFICATION_SOUNDS: readonly DewNotificationSoundOption[] = [
  {
    id: 'dew_pure',
    name: 'Giọt Sương Mai',
    description: 'Thanh, gọn, nhẹ nhàng',
    isDefault: false,
  },
  {
    id: 'dew_double',
    name: 'Giọt Nước Kép',
    description: 'Vui tai kiểu "tinh-tong"',
    isDefault: true,
  },
  {
    id: 'dew_crystal',
    name: 'Bong Bóng Pha Lê',
    description: 'Trong trẻo, nổi bật',
    isDefault: false,
  },
] as const;

const VALID_IDS = new Set<string>(DEW_NOTIFICATION_SOUNDS.map((s) => s.id));

const NATIVE_WAV_SOURCES: Record<DewNotificationSoundId, number> = {
  dew_pure: require('../assets/audio/dew-pure.wav'),
  dew_double: require('../assets/audio/dew-double.wav'),
  dew_crystal: require('../assets/audio/dew-crystal.wav'),
};

function normalizeSoundId(raw: unknown): DewNotificationSoundId {
  const id = String(raw || '').trim();
  return VALID_IDS.has(id) ? (id as DewNotificationSoundId) : DEFAULT_DEW_NOTIF_SOUND_ID;
}

function readWebStorage(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

let cachedSoundId: DewNotificationSoundId = normalizeSoundId(
  Platform.OS === 'web' ? readWebStorage(DEW_NOTIF_SOUND_ID_KEY) : DEFAULT_DEW_NOTIF_SOUND_ID,
);

let cachedEnabled: boolean = (() => {
  if (Platform.OS !== 'web') return true;
  const saved = readWebStorage(DEW_NOTIF_SOUND_ENABLED_KEY);
  if (saved === null) return true;
  return saved !== 'false' && saved !== '0';
})();

let hydrated = Platform.OS === 'web';
let lastAutoPlayAt = 0;
let sharedWebAudioCtx: AudioContext | null = null;
const nativePlayers = new Map<DewNotificationSoundId, AudioPlayer>();

export async function hydrateDewNotifSoundPrefs(): Promise<{ soundId: DewNotificationSoundId; enabled: boolean }> {
  if (Platform.OS === 'web') {
    cachedSoundId = normalizeSoundId(readWebStorage(DEW_NOTIF_SOUND_ID_KEY));
    const saved = readWebStorage(DEW_NOTIF_SOUND_ENABLED_KEY);
    cachedEnabled = saved === null ? true : saved !== 'false' && saved !== '0';
    hydrated = true;
    return { soundId: cachedSoundId, enabled: cachedEnabled };
  }
  try {
    const [savedId, savedEnabled] = await Promise.all([
      AsyncStorage.getItem(DEW_NOTIF_SOUND_ID_KEY),
      AsyncStorage.getItem(DEW_NOTIF_SOUND_ENABLED_KEY),
    ]);
    if (savedId) cachedSoundId = normalizeSoundId(savedId);
    if (savedEnabled !== null) cachedEnabled = savedEnabled !== 'false' && savedEnabled !== '0';
  } catch {
    /* ignore storage error */
  } finally {
    hydrated = true;
  }
  return { soundId: cachedSoundId, enabled: cachedEnabled };
}

// Tự động hydrate sớm trên iOS / Android
if (!hydrated) {
  void hydrateDewNotifSoundPrefs();
}

export function getSelectedNotifSoundId(): DewNotificationSoundId {
  if (Platform.OS === 'web') {
    const saved = readWebStorage(DEW_NOTIF_SOUND_ID_KEY);
    if (saved) cachedSoundId = normalizeSoundId(saved);
  }
  return cachedSoundId;
}

export function setSelectedNotifSoundId(id: string): DewNotificationSoundId {
  const normalized = normalizeSoundId(id);
  cachedSoundId = normalized;
  try {
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      localStorage.setItem(DEW_NOTIF_SOUND_ID_KEY, normalized);
    } else {
      void AsyncStorage.setItem(DEW_NOTIF_SOUND_ID_KEY, normalized).catch(() => {});
    }
    DeviceEventEmitter.emit(DEW_NOTIF_SOUND_CHANGED_EVENT, { soundId: normalized, enabled: cachedEnabled });
  } catch {
    /* ignore storage error */
  }
  return normalized;
}

export function isNotifSoundEnabled(): boolean {
  if (Platform.OS === 'web') {
    const saved = readWebStorage(DEW_NOTIF_SOUND_ENABLED_KEY);
    if (saved !== null) cachedEnabled = saved !== 'false' && saved !== '0';
  }
  return cachedEnabled;
}

export function setNotifSoundEnabled(enabled: boolean): boolean {
  const next = Boolean(enabled);
  cachedEnabled = next;
  try {
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      localStorage.setItem(DEW_NOTIF_SOUND_ENABLED_KEY, next ? 'true' : 'false');
    } else {
      void AsyncStorage.setItem(DEW_NOTIF_SOUND_ENABLED_KEY, next ? 'true' : 'false').catch(() => {});
    }
    DeviceEventEmitter.emit(DEW_NOTIF_SOUND_CHANGED_EVENT, { soundId: cachedSoundId, enabled: next });
  } catch {
    /* ignore storage error */
  }
  return next;
}

function getWebAudioContext(): AudioContext | null {
  try {
    const g = globalThis as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const Ctor = g.AudioContext || g.webkitAudioContext;
    if (!Ctor) return null;
    if (!sharedWebAudioCtx || sharedWebAudioCtx.state === 'closed') {
      sharedWebAudioCtx = new Ctor();
    }
    return sharedWebAudioCtx;
  } catch {
    return null;
  }
}

function schedulePitchDrop(
  ctx: AudioContext,
  startAt: number,
  startFreq: number,
  endFreq: number,
  sweepSec: number,
  peakGain: number,
  fadeEndSec: number,
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(startFreq, startAt);
  osc.frequency.exponentialRampToValueAtTime(endFreq, startAt + sweepSec);

  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.linearRampToValueAtTime(peakGain * getEffectGain(), startAt + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + fadeEndSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + fadeEndSec + 0.015);
}

function scheduleCrystalHarmonic(
  ctx: AudioContext,
  startAt: number,
  freq: number,
  peakGain: number,
  fadeSec: number,
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, startAt);

  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.linearRampToValueAtTime(peakGain * getEffectGain(), startAt + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + fadeSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + fadeSec + 0.015);
}

function playViaWebAudio(soundId: DewNotificationSoundId): boolean {
  const ctx = getWebAudioContext();
  if (!ctx) return false;
  const trigger = () => {
    try {
      const base = ctx.currentTime + 0.004;
      if (soundId === 'dew_pure') {
        schedulePitchDrop(ctx, base, 480, 1150, 0.09, 0.28, 0.13);
      } else if (soundId === 'dew_crystal') {
        schedulePitchDrop(ctx, base, 580, 1380, 0.09, 0.26, 0.125);
        scheduleCrystalHarmonic(ctx, base + 0.06, 1760, 0.14, 0.22);
      } else {
        schedulePitchDrop(ctx, base, 520, 1080, 0.08, 0.26, 0.115);
        schedulePitchDrop(ctx, base + 0.095, 680, 1420, 0.10, 0.28, 0.14);
      }
    } catch {
      /* ignore Web Audio schedule errors */
    }
  };
  if (ctx.state === 'suspended') {
    void ctx.resume().then(trigger).catch(() => {});
  } else {
    trigger();
  }
  return true;
}

function playViaNativeAudio(soundId: DewNotificationSoundId): boolean {
  try {
    let player = nativePlayers.get(soundId);
    if (!player) {
      player = createAudioPlayer(NATIVE_WAV_SOURCES[soundId]);
      nativePlayers.set(soundId, player);
    }
    player.volume = getEffectGain();
    void player.seekTo(0)
      .then(() => player!.play())
      .catch(() => {
        try {
          player!.play();
        } catch {
          /* ignore */
        }
      });
    return true;
  } catch {
    return false;
  }
}

/**
 * Phát âm thanh thông báo Giọt Nước cho tài khoản GiaSuTinHoc24h.
 * - Khi không truyền overrideId: kiểm tra isNotifSoundEnabled() + chống dội 450ms.
 * - Khi truyền overrideId (nghe thử): phát ngay âm thanh được chọn.
 */
export function playDewNotificationSound(overrideId?: string): boolean {
  try {
    const isPreview = Boolean(overrideId);
    if (!isPreview) {
      if (!isNotifSoundEnabled()) return false;
      const now = Date.now();
      if (now - lastAutoPlayAt < 450) return false;
      lastAutoPlayAt = now;
    }
    const soundId = isPreview ? normalizeSoundId(overrideId) : getSelectedNotifSoundId();
    if (Platform.OS === 'web') {
      return playViaWebAudio(soundId);
    }
    return playViaNativeAudio(soundId);
  } catch {
    return false;
  }
}
