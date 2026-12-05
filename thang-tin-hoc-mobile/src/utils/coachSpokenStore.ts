import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

export const COACH_SPOKEN_STORAGE_KEY = 'dew_coach_spoken_v1';
export const AUTO_SPOKEN_KEYS = new Set<string>();

let spokenHydrated = false;
let spokenHydratePromise: Promise<void> | null = null;

function readWebPersistedKeys(): string[] {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(COACH_SPOKEN_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

export async function ensureSpokenKeysHydrated(): Promise<void> {
  if (spokenHydrated) return;
  if (Platform.OS === 'web') {
    readWebPersistedKeys().forEach((k) => AUTO_SPOKEN_KEYS.add(k));
    spokenHydrated = true;
    return;
  }
  if (!spokenHydratePromise) {
    spokenHydratePromise = AsyncStorage.getItem(COACH_SPOKEN_STORAGE_KEY)
      .then((raw) => {
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) {
          parsed.forEach((k) => {
            if (typeof k === 'string') AUTO_SPOKEN_KEYS.add(k);
          });
        }
      })
      .catch(() => {})
      .finally(() => {
        spokenHydrated = true;
      });
  }
  await spokenHydratePromise;
}

export function hasSpokenKeySync(persistKey: string): boolean {
  if (!persistKey) return false;
  if (AUTO_SPOKEN_KEYS.has(persistKey)) return true;
  if (Platform.OS === 'web') {
    readWebPersistedKeys().forEach((k) => AUTO_SPOKEN_KEYS.add(k));
    spokenHydrated = true;
    return AUTO_SPOKEN_KEYS.has(persistKey);
  }
  return false;
}

export function markSpokenKeyPersisted(persistKey: string): void {
  if (!persistKey) return;
  AUTO_SPOKEN_KEYS.add(persistKey);
  const list = Array.from(AUTO_SPOKEN_KEYS).slice(-120);
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(COACH_SPOKEN_STORAGE_KEY, JSON.stringify(list));
    } catch {
      // ignore storage quota errors
    }
    return;
  }
  void AsyncStorage.setItem(COACH_SPOKEN_STORAGE_KEY, JSON.stringify(list)).catch(() => {});
}

export function resetCoachSpokenSession(): void {
  AUTO_SPOKEN_KEYS.clear();
  spokenHydrated = false;
  spokenHydratePromise = null;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(COACH_SPOKEN_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  void AsyncStorage.removeItem(COACH_SPOKEN_STORAGE_KEY).catch(() => {});
}
