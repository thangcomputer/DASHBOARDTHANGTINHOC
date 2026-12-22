import { useCallback, useEffect, useRef } from 'react';
import { Platform, Vibration } from 'react-native';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { getMobileSoundEnabled, subscribeToMobileSoundPreference } from '../../services/soundPreferences';
import { isHapticsEnabled, triggerDewHaptic, type DewHapticType } from '../../utils/dewHaptics';

export type GameSound = 'tap' | 'pick' | 'drop' | 'correct' | 'wrong' | 'hint' | 'win' | 'sad' | 'lightning' | 'mascotVictory' | 'streak' | 'chest';
export type HapticKind = 'light' | 'medium' | 'success' | 'error' | 'celebration';

let mobileSoundEnabledCache = true;
getMobileSoundEnabled().then((enabled) => { mobileSoundEnabledCache = enabled; }).catch(() => { });
subscribeToMobileSoundPreference((enabled) => { mobileSoundEnabledCache = enabled; });

const HAPTIC_KIND_MAP: Record<HapticKind, DewHapticType> = {
  light: 'tap',
  medium: 'medium',
  success: 'correct',
  error: 'wrong',
  celebration: 'celebration',
};

/** Phản hồi rung đa cấp độ theo thao tác; ưu tiên Taptic/Haptics gốc trên iOS/Android, tôn trọng cài đặt rung độc lập với âm thanh. */
export function triggerMobileHaptic(kind: HapticKind = 'light') {
  if (!isHapticsEnabled()) return;
  try {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }
      const nav = typeof navigator !== 'undefined' ? navigator : null;
      if (nav && typeof nav.vibrate === 'function') {
        const webPatterns: Record<HapticKind, number | number[]> = {
          light: 8,
          medium: 14,
          success: [12, 35, 18],
          error: [28, 45, 36],
          celebration: [18, 40, 22, 40, 32],
        };
        nav.vibrate(webPatterns[kind] ?? 8);
      }
      return;
    }
    if (triggerDewHaptic(HAPTIC_KIND_MAP[kind] || 'tap')) {
      return;
    }
    const nativePatterns: Record<HapticKind, number | number[]> = {
      light: 10,
      medium: 16,
      success: [0, 14, 35, 20],
      error: 110,
      celebration: [0, 24, 45, 30, 45, 50],
    };
    Vibration.vibrate(nativePatterns[kind] ?? 10);
  } catch {
    /* thiết bị không hỗ trợ rung - bỏ qua */
  }
}

type Note = { freq: number; at?: number; dur?: number; slideTo?: number };
const WEB_NOTES: Record<GameSound, [Note[], OscillatorType, number]> = {
  tap: [[{ freq: 660, dur: 0.05 }], 'triangle', 0.08],
  pick: [[{ freq: 520, dur: 0.06, slideTo: 760 }], 'triangle', 0.1],
  drop: [[{ freq: 760, dur: 0.07, slideTo: 440 }], 'triangle', 0.1],
  correct: [[{ freq: 659, dur: 0.12 }, { freq: 880, at: 0.09, dur: 0.12 }, { freq: 1319, at: 0.18, dur: 0.22 }], 'triangle', 0.16],
  wrong: [[{ freq: 330, dur: 0.2, slideTo: 247 }, { freq: 247, at: 0.18, dur: 0.32, slideTo: 165 }], 'sawtooth', 0.07],
  hint: [[{ freq: 988, dur: 0.1 }, { freq: 1319, at: 0.07, dur: 0.16 }], 'sine', 0.12],
  win: [[{ freq: 523, dur: 0.14 }, { freq: 659, at: 0.12, dur: 0.14 }, { freq: 784, at: 0.24, dur: 0.14 }, { freq: 1047, at: 0.36, dur: 0.34 }, { freq: 1319, at: 0.5, dur: 0.4 }], 'triangle', 0.16],
  sad: [[{ freq: 392, dur: 0.28 }, { freq: 349, at: 0.26, dur: 0.28 }, { freq: 311, at: 0.52, dur: 0.5, slideTo: 262 }], 'sine', 0.14],
  lightning: [
    [
      { freq: 1400, dur: 0.12, slideTo: 180 },
      { freq: 523, at: 0.08, dur: 0.12 },
      { freq: 659, at: 0.15, dur: 0.12 },
      { freq: 784, at: 0.22, dur: 0.14 },
      { freq: 1046, at: 0.30, dur: 0.35 },
      { freq: 1319, at: 0.40, dur: 0.40 },
    ],
    'sawtooth',
    0.20,
  ],
  mascotVictory: [
    [
      { freq: 523, at: 0.0, dur: 0.16 },
      { freq: 659, at: 0.14, dur: 0.16 },
      { freq: 784, at: 0.28, dur: 0.16 },
      { freq: 1046, at: 0.42, dur: 0.24 },
      { freq: 1318, at: 0.58, dur: 0.28 },
      { freq: 1568, at: 0.74, dur: 0.55 },
    ],
    'triangle',
    0.24,
  ],
  streak: [[{ freq: 587.33, dur: 0.08 }, { freq: 783.99, at: 0.06, dur: 0.09 }, { freq: 1174.66, at: 0.12, dur: 0.18 }], 'triangle', 0.14],
  chest: [
    [
      { freq: 180, dur: 0.18, slideTo: 120 },
      { freq: 392, at: 0.2, dur: 0.12 },
      { freq: 523, at: 0.3, dur: 0.12 },
      { freq: 659, at: 0.4, dur: 0.14 },
      { freq: 784, at: 0.5, dur: 0.16 },
      { freq: 1046, at: 0.62, dur: 0.5 },
    ],
    'triangle',
    0.18,
  ],
};

let webCtx: AudioContext | null = null;
function playWeb(name: GameSound) {
  try {
    const Ctor = (globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
      || (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    webCtx = webCtx || new Ctor();
    if (webCtx.state === 'suspended') void webCtx.resume();
    const [notes, type, volume] = WEB_NOTES[name];
    const start = webCtx.currentTime;
    for (const { freq, at = 0, dur = 0.14, slideTo } of notes) {
      const osc = webCtx.createOscillator();
      const gain = webCtx.createGain();
      const t = start + at;
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(volume, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(webCtx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }
  } catch {
    /* trình duyệt chặn âm thanh - bỏ qua */
  }
}

const NATIVE_GAME_SOURCES = {
  tap: require('../../assets/audio/game-tap.wav'),
  pick: require('../../assets/audio/game-pick.wav'),
  drop: require('../../assets/audio/game-drop.wav'),
  correct: require('../../assets/audio/game-correct.wav'),
  wrong: require('../../assets/audio/game-wrong.wav'),
  hint: require('../../assets/audio/game-hint.wav'),
  win: require('../../assets/audio/game-win.wav'),
  sad: require('../../assets/audio/game-sad.wav'),
  streak: require('../../assets/audio/game-streak.wav'),
  lightning: require('../../assets/audio/game-lightning.wav'),
  mascotVictory: require('../../assets/audio/game-mascot-victory.wav'),
  chest: require('../../assets/audio/game-chest.wav'),
} as const;

type GamePlayerKey = keyof typeof NATIVE_GAME_SOURCES;
const lazyGamePlayers = new Map<GamePlayerKey, AudioPlayer>();

function getOrCreateGamePlayer(key: GamePlayerKey): AudioPlayer | null {
  try {
    let player = lazyGamePlayers.get(key);
    if (!player) {
      player = createAudioPlayer(NATIVE_GAME_SOURCES[key]);
      lazyGamePlayers.set(key, player);
    }
    return player;
  } catch {
    return null;
  }
}

/** Âm thanh + rung cho trò chơi luyện tập; tôn trọng nút tắt âm thanh của app. */
export function useGameSounds() {
  const enabledRef = useRef(true);

  useEffect(() => {
    let active = true;
    getMobileSoundEnabled().then((enabled) => { if (active) enabledRef.current = enabled; }).catch(() => { });
    const unsubscribe = subscribeToMobileSoundPreference((enabled) => { enabledRef.current = enabled; });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return useCallback((name: GameSound) => {
    if (!enabledRef.current) return;
    mobileSoundEnabledCache = enabledRef.current;
    if (name === 'tap' || name === 'hint') triggerMobileHaptic('light');
    else if (name === 'pick' || name === 'drop') triggerMobileHaptic('medium');
    else if (name === 'correct') triggerMobileHaptic('success');
    else if (name === 'wrong' || name === 'sad') triggerMobileHaptic('error');
    else if (name === 'win' || name === 'lightning' || name === 'mascotVictory' || name === 'streak' || name === 'chest') triggerMobileHaptic('celebration');

    if (Platform.OS === 'web') {
      playWeb(name);
      return;
    }
    const key: GamePlayerKey = name in NATIVE_GAME_SOURCES ? (name as GamePlayerKey) : 'win';
    const player = getOrCreateGamePlayer(key);
    if (!player) return;
    void player.seekTo(0).then(() => player.play()).catch(() => { });
  }, []);
}
