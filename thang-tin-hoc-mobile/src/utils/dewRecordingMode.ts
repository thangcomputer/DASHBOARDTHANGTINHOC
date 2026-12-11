import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import { getMobileSoundEnabled, setMobileSoundEnabled } from '../services/soundPreferences';

const QUIET_KEY = 'dew_recording_quiet_v1';
const PREMIERE_SEEN_KEY = 'dew_premiere_seen_v1';
const QUIET_EVENT = 'dew:recording-quiet';
export const DEW_PREMIERE_EVENT = 'dew:play-premiere';
export const DEW_MILESTONE_EVENT = 'dew:milestone';
export const DEW_XP_BURST_EVENT = 'dew:xp-burst';

let quiet = false;
let quietLoaded = false;
let soundBeforeQuiet: boolean | null = null;

export function isDewRecordingQuiet() {
  return quiet;
}

export async function loadDewRecordingMode() {
  if (quietLoaded) return quiet;
  try {
    quiet = (await AsyncStorage.getItem(QUIET_KEY)) === '1';
  } catch {
    quiet = false;
  }
  quietLoaded = true;
  return quiet;
}

export async function setDewRecordingQuiet(next: boolean) {
  if (next === quiet && quietLoaded) return;
  if (next && !quiet) {
    soundBeforeQuiet = await getMobileSoundEnabled().catch(() => true);
    await setMobileSoundEnabled(false).catch(() => undefined);
  }
  if (!next && quiet && soundBeforeQuiet !== null) {
    await setMobileSoundEnabled(soundBeforeQuiet).catch(() => undefined);
    soundBeforeQuiet = null;
  }
  quiet = next;
  quietLoaded = true;
  try {
    await AsyncStorage.setItem(QUIET_KEY, next ? '1' : '0');
  } catch {
    // The in-memory flag still applies for this session.
  }
  DeviceEventEmitter.emit(QUIET_EVENT, next);
}

export function subscribeDewRecordingQuiet(listener: (on: boolean) => void) {
  const sub = DeviceEventEmitter.addListener(QUIET_EVENT, listener);
  return () => sub.remove();
}

export function requestDewPremiere() {
  DeviceEventEmitter.emit(DEW_PREMIERE_EVENT);
}

export async function getDewPremiereSeen(userId?: string) {
  try {
    const scopedKey = userId ? `${PREMIERE_SEEN_KEY}:${userId}` : PREMIERE_SEEN_KEY;
    const scoped = await AsyncStorage.getItem(scopedKey);
    if (scoped === '1') return true;
    return (await AsyncStorage.getItem(PREMIERE_SEEN_KEY)) === '1';
  } catch {
    return false;
  }
}

export async function markDewPremiereSeen(userId?: string) {
  try {
    await AsyncStorage.setItem(PREMIERE_SEEN_KEY, '1');
    if (userId) {
      await AsyncStorage.setItem(`${PREMIERE_SEEN_KEY}:${userId}`, '1');
    }
  } catch {
    // A missed write only replays the intro next launch.
  }
}
