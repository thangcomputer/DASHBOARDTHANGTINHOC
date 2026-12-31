import { useEffect, useMemo, useRef } from 'react';
import { DeviceEventEmitter, Platform } from 'react-native';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from './src/app/AuthContext';
import { LanguageProvider } from './src/i18n/LanguageContext';
import { ThemeProvider, useAppTheme } from './src/theme/ThemeContext';
import { RootNavigator } from './src/navigation/RootNavigator';
import { navigationRef } from './src/navigation/navigationRef';
import { mobileLinkingConfig } from './src/navigation/linking';
import { AppAlertHost } from './src/components/AppAlertHost';
import { AppErrorBoundary } from './src/components/AppErrorBoundary';
import { GiaSuTinHoc24hTypeBridge } from './src/components/giasutinhoc24h/GiaSuTinHoc24hTypeBridge';
import { useIsGiaSuTinHoc24hAccount } from './src/utils/giaSuTinHoc24hTheme';
import {
  getBrandAssets,
  mapBrandAssetsFromData,
  resolveMobileWebFavicon,
  type MobileBrandAssets,
  type WebSettingsData,
} from './src/services/webSettingsApi';
import { SOCKET_EVENTS } from './src/services/socketService';
import {
  useFonts,
  BeVietnamPro_400Regular,
  BeVietnamPro_500Medium,
  BeVietnamPro_600SemiBold,
  BeVietnamPro_700Bold,
  BeVietnamPro_800ExtraBold,
} from '@expo-google-fonts/be-vietnam-pro';

const mobileSystemFont = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const CENTER_THEME_COLOR = '#DC2626';
const ADMIN_THEME_COLOR = '#DC2626';
const GIASUTINHOC24H_THEME_COLOR = '#DC2626';

function detectFaviconType(href: string): string {
  const clean = String(href || '').split('?')[0].toLowerCase();
  if (clean.startsWith('data:image/png')) return 'image/png';
  if (clean.endsWith('.svg')) return 'image/svg+xml';
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.ico')) return 'image/x-icon';
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.gif')) return 'image/gif';
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg';
  return 'image/png';
}

function appendCacheBuster(href: string, rev: number): string {
  if (!href || href.startsWith('data:') || rev <= 0) return href;
  return `${href}${href.includes('?') ? '&' : '?'}v=${rev}`;
}

function applyWebFavicon(href: string, themeColor?: string) {
  if (Platform.OS !== 'web' || typeof document === 'undefined' || !href) return;
  const type = detectFaviconType(href);

  document.querySelectorAll("link[rel*='icon']").forEach((el) => {
    el.parentNode?.removeChild(el);
  });

  const iconLink = document.createElement('link');
  iconLink.id = 'mobile-app-favicon';
  iconLink.rel = 'icon';
  iconLink.type = type;
  iconLink.href = href;
  document.head.appendChild(iconLink);

  const shortcutLink = document.createElement('link');
  shortcutLink.id = 'mobile-app-shortcut-icon';
  shortcutLink.rel = 'shortcut icon';
  shortcutLink.type = type;
  shortcutLink.href = href;
  document.head.appendChild(shortcutLink);

  const appleLink = document.createElement('link');
  appleLink.id = 'mobile-app-apple-icon';
  appleLink.rel = 'apple-touch-icon';
  appleLink.href = href;
  document.head.appendChild(appleLink);

  if (themeColor) {
    let meta = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.setAttribute('content', themeColor);
  }
}

function MobileWebFaviconBridge() {
  const { user } = useAuth();
  const isGiaSuTinHoc24h = useIsGiaSuTinHoc24hAccount();
  const revRef = useRef(0);
  const lastFocusSyncRef = useRef(0);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return undefined;
    let alive = true;
    const roleStr = String(user?.role || '').toLowerCase();
    const isAdmin = roleStr === 'admin' || roleStr === 'staff';
    const themeColor = isAdmin
      ? ADMIN_THEME_COLOR
      : isGiaSuTinHoc24h
        ? GIASUTINHOC24H_THEME_COLOR
        : CENTER_THEME_COLOR;

    const applyAssets = (assets: MobileBrandAssets) => {
      if (!alive) return;
      const { href, isCustom } = resolveMobileWebFavicon(assets, { isAdmin, isGiaSuTinHoc24h });
      if (!href) return;
      revRef.current += 1;
      applyWebFavicon(isCustom ? appendCacheBuster(href, revRef.current) : href, themeColor);
    };

    const syncFavicon = (forceRefresh = false) => {
      getBrandAssets(forceRefresh)
        .then(applyAssets)
        .catch(() => {});
    };

    syncFavicon(true);

    const onSettingsUpdated = (payload?: unknown) => {
      if (payload && typeof payload === 'object') {
        applyAssets(mapBrandAssetsFromData(payload as WebSettingsData));
      }
      syncFavicon(true);
    };

    const onSocketConnected = () => {
      syncFavicon(true);
    };

    const onWindowActive = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastFocusSyncRef.current < 3000) return;
      lastFocusSyncRef.current = now;
      syncFavicon(true);
    };

    const settingsSub = DeviceEventEmitter.addListener(SOCKET_EVENTS.WEB_SETTINGS_UPDATED, onSettingsUpdated);
    const connectSub = DeviceEventEmitter.addListener(SOCKET_EVENTS.CONNECTED, onSocketConnected);
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', onWindowActive);
    }
    document.addEventListener('visibilitychange', onWindowActive);

    return () => {
      alive = false;
      settingsSub.remove();
      connectSub.remove();
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', onWindowActive);
      }
      document.removeEventListener('visibilitychange', onWindowActive);
    };
  }, [user?.id, user?.role, isGiaSuTinHoc24h]);

  return null;
}

function AppNavigationShell() {
  const { isDark } = useAppTheme();

  const navTheme = useMemo(
    () => (isDark
      ? {
        ...DarkTheme,
        colors: {
          ...DarkTheme.colors,
          primary: '#F87171',
          background: '#0B1018',
          card: '#111827',
          text: '#F8FAFC',
          border: 'rgba(148, 163, 184, 0.22)',
        },
      }
      : {
        ...DefaultTheme,
        colors: {
          ...DefaultTheme.colors,
          background: '#FFF7F7',
        },
      }),
    [isDark],
  );

  return (
    <NavigationContainer ref={navigationRef} linking={mobileLinkingConfig} theme={navTheme}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <RootNavigator />
    </NavigationContainer>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    BeVietnamPro_400Regular,
    BeVietnamPro_500Medium,
    BeVietnamPro_600SemiBold,
    BeVietnamPro_700Bold,
    BeVietnamPro_800ExtraBold,
  });
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return undefined;

    const rootFont = document.documentElement.style.fontFamily;
    const bodyFont = document.body.style.fontFamily;
    document.documentElement.style.fontFamily = mobileSystemFont;
    document.body.style.fontFamily = mobileSystemFont;

    let styleEl = document.getElementById('dew-mobile-web-focus-reset') as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'dew-mobile-web-focus-reset';
      styleEl.textContent = [
        'button:focus, [role="button"]:focus, [tabindex]:focus { outline: none !important; }',
        'button:focus-visible, [role="button"]:focus-visible { outline: 2px solid rgba(220, 38, 38, 0.55) !important; outline-offset: 2px !important; }',
      ].join('\n');
      document.head.appendChild(styleEl);
    }

    return () => {
      document.documentElement.style.fontFamily = rootFont;
      document.body.style.fontFamily = bodyFont;
    };
  }, []);

  if (!fontsLoaded && !fontError) return null;

  return (
    <AppErrorBoundary>
      <SafeAreaProvider>
        <ThemeProvider>
          <LanguageProvider>
            <AuthProvider>
              <MobileWebFaviconBridge />
              <GiaSuTinHoc24hTypeBridge>
                <AppNavigationShell />
                <AppAlertHost />
              </GiaSuTinHoc24hTypeBridge>
            </AuthProvider>
          </LanguageProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </AppErrorBoundary>
  );
}
