import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { themeState } from './tokens';

export type ThemeMode = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'cms_theme';

function normalizeThemeMode(value: unknown): ThemeMode {
  if (value === 'dark') return 'dark';
  if (value === 'system' && Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}

function readInitialWebTheme(): ThemeMode {
  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved) return normalizeThemeMode(saved);
    }
  } catch {
    // ignore storage read failure
  }
  return 'light';
}

function applyDomTheme(mode: ThemeMode) {
  themeState.dark = mode === 'dark';
  if (Platform.OS !== 'web' || typeof document === 'undefined' || !document.documentElement) return;
  const root = document.documentElement;
  root.dataset.theme = mode;
  root.classList.toggle('dark', mode === 'dark');
  root.style.colorScheme = mode;
  if (document.body) {
    document.body.style.backgroundColor = mode === 'dark' ? '#0B1018' : '#EAF9F5';
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', mode === 'dark' ? '#0B1018' : '#22C55E');
  }
  let styleEl = document.getElementById('mobile-web-dark-mode-base') as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'mobile-web-dark-mode-base';
    styleEl.textContent = [
      'html[data-theme="dark"] body, html[data-theme="dark"] #root {',
      '  background-color: #0B1018 !important;',
      '  color: #F8FAFC !important;',
      '  color-scheme: dark;',
      '}',
    ].join('\n');
    document.head.appendChild(styleEl);
  }
}

const initialTheme = readInitialWebTheme();
applyDomTheme(initialTheme);

async function persistTheme(mode: ThemeMode) {
  try {
    await AsyncStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // ignore AsyncStorage errors
  }
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // ignore localStorage quota errors
    }
  }
}

export interface ThemeContextValue {
  theme: ThemeMode;
  isDark: boolean;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: initialTheme,
  isDark: initialTheme === 'dark',
  setTheme: () => {},
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(initialTheme);

  // Sync synchronously before children evaluate createThemedStyles Proxies.
  themeState.dark = mode === 'dark';

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(THEME_STORAGE_KEY);
        if (!active) return;
        const resolved = stored ? normalizeThemeMode(stored) : readInitialWebTheme();
        applyDomTheme(resolved);
        setModeState((prev) => (prev === resolved ? prev : resolved));
      } catch {
        // ignore startup read errors
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const onStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY) {
        const next = normalizeThemeMode(event.newValue);
        applyDomTheme(next);
        setModeState(next);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setTheme = useCallback((nextMode: ThemeMode) => {
    const resolved: ThemeMode = nextMode === 'dark' ? 'dark' : 'light';
    applyDomTheme(resolved);
    setModeState(resolved);
    void persistTheme(resolved);
  }, []);

  const toggleTheme = useCallback(() => {
    setModeState((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      applyDomTheme(next);
      void persistTheme(next);
      return next;
    });
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme: mode,
      isDark: mode === 'dark',
      setTheme,
      toggleTheme,
    }),
    [mode, setTheme, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
