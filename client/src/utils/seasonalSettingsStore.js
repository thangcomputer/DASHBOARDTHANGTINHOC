import { useEffect, useState } from 'react';
import { DEFAULT_SEASONAL_CONFIG, sanitizeSeasonalConfig } from '../../../shared/seasonalConfig.mjs';
import { clearWebSettingsCache, getWebSettingsCached } from '../services/api';

const STORAGE_SYNC_KEY = 'cms_web_settings_sync_v1';

let state = {
  loaded: false,
  seasonalConfig: sanitizeSeasonalConfig(DEFAULT_SEASONAL_CONFIG),
  studentBanners: [],
  studentBannerSpeed: 5,
  teacherBanners: [],
  teacherBannerSpeed: 5,
};

let loadPromise = null;
let lastFetchedAt = 0;
const listeners = new Set();

function notify() {
  for (const fn of listeners) {
    try {
      fn(state);
    } catch {
      // ignore subscriber errors
    }
  }
}

export function getWebSeasonalState() {
  return state;
}

export function subscribeWebSeasonalState(listener) {
  if (typeof listener !== 'function') return () => {};
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function applyWebSettingsPayload(data) {
  if (!data || typeof data !== 'object') return;
  const next = { ...state, loaded: true };
  if (data.seasonalConfig !== undefined) {
    next.seasonalConfig = sanitizeSeasonalConfig(data.seasonalConfig);
  }
  if (Array.isArray(data.studentBanners)) {
    next.studentBanners = data.studentBanners;
  }
  if (data.studentBannerSpeed !== undefined) {
    next.studentBannerSpeed = Math.max(1, Number(data.studentBannerSpeed) || 5);
  }
  if (Array.isArray(data.teacherBanners)) {
    next.teacherBanners = data.teacherBanners;
  }
  if (data.teacherBannerSpeed !== undefined) {
    next.teacherBannerSpeed = Math.max(1, Number(data.teacherBannerSpeed) || 5);
  }
  state = next;
  notify();
}

export function broadcastWebSettingsSync(data) {
  applyWebSettingsPayload(data);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      STORAGE_SYNC_KEY,
      JSON.stringify({ ts: Date.now(), data }),
    );
  } catch {
    // ignore storage quota / private mode errors
  }
}

export function ensureWebSeasonalStateLoaded(force = false) {
  if (!force && state.loaded) return Promise.resolve(state);
  if (!force && loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      const res = await getWebSettingsCached({ force });
      lastFetchedAt = Date.now();
      if (res?.success && res?.data) {
        applyWebSettingsPayload(res.data);
      } else {
        state = { ...state, loaded: true };
        notify();
      }
    } catch {
      state = { ...state, loaded: true };
      notify();
    } finally {
      loadPromise = null;
    }
    return state;
  })();

  return loadPromise;
}

if (typeof window !== 'undefined') {
  window.addEventListener('web-settings-changed', () => {
    clearWebSettingsCache();
    ensureWebSeasonalStateLoaded(true);
  });

  window.addEventListener('storage', (e) => {
    if (e.key !== STORAGE_SYNC_KEY || !e.newValue) return;
    try {
      const parsed = JSON.parse(e.newValue);
      clearWebSettingsCache();
      if (parsed?.data && typeof parsed.data === 'object') {
        applyWebSettingsPayload(parsed.data);
      } else {
        ensureWebSeasonalStateLoaded(true);
      }
    } catch {
      ensureWebSeasonalStateLoaded(true);
    }
  });

  const refreshIfStale = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (Date.now() - lastFetchedAt > 3000) {
      clearWebSettingsCache();
      ensureWebSeasonalStateLoaded(true);
    }
  };
  window.addEventListener('focus', refreshIfStale);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', refreshIfStale);
  }
}

export function useWebSeasonalState() {
  const [snap, setSnap] = useState(getWebSeasonalState);

  useEffect(() => {
    const unsub = subscribeWebSeasonalState(setSnap);
    ensureWebSeasonalStateLoaded(false);
    return unsub;
  }, []);

  return snap;
}
