import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import * as Font from 'expo-font';
import {
  BeVietnamPro_400Regular,
  BeVietnamPro_500Medium,
  BeVietnamPro_600SemiBold,
  BeVietnamPro_700Bold,
} from '@expo-google-fonts/be-vietnam-pro';
import { useAuth } from '../../app/AuthContext';
import { setDewNativeTypographyEnabled } from '../../i18n/reactNativeTranslated';
import { dewFontFamily } from '../../theme/dewskillTokens';

const SYSTEM_WEB_FONT =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

const WEB_LINK_ID = 'dew-be-vietnam-pro';
const WEB_STYLE_ID = 'dew-be-vietnam-pro-css';

let nativeFontsPromise: Promise<void> | null = null;
let nativeFontsLoaded = false;

function ensureNativeFontsLoaded(): Promise<void> {
  if (nativeFontsLoaded) return Promise.resolve();
  if (!nativeFontsPromise) {
    nativeFontsPromise = Font.loadAsync({
      BeVietnamPro_400Regular,
      BeVietnamPro_500Medium,
      BeVietnamPro_600SemiBold,
      BeVietnamPro_700Bold,
    })
      .then(() => {
        nativeFontsLoaded = true;
      })
      .catch(() => {
        nativeFontsLoaded = false;
      });
  }
  return nativeFontsPromise;
}

function injectWebFontLink() {
  if (typeof document === 'undefined') return;
  if (!document.getElementById(WEB_LINK_ID)) {
    const link = document.createElement('link');
    link.id = WEB_LINK_ID;
    link.rel = 'stylesheet';
    link.href =
      'https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&display=swap';
    document.head.appendChild(link);
  }
  if (!document.getElementById(WEB_STYLE_ID)) {
    const style = document.createElement('style');
    style.id = WEB_STYLE_ID;
    style.textContent = `html, body, input, textarea, button, select { font-family: ${dewFontFamily.web} !important; }`;
    document.head.appendChild(style);
  }
}

function removeWebFontStyle() {
  if (typeof document === 'undefined') return;
  document.getElementById(WEB_STYLE_ID)?.remove();
}

function setWebDocumentFont(family: string) {
  if (typeof document === 'undefined') return;
  document.documentElement.style.fontFamily = family;
  document.body.style.fontFamily = family;
}

/**
 * Gắn Be Vietnam Pro cho tài khoản đã đăng nhập mà không monkey-patch Text.render / cloneElement.
 */
export function DewSkillTypeBridge({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const useDewTypography = Boolean(user);

  useEffect(() => {
    if (!useDewTypography) {
      if (Platform.OS === 'web') {
        removeWebFontStyle();
        setWebDocumentFont(SYSTEM_WEB_FONT);
      } else {
        setDewNativeTypographyEnabled(false);
      }
      return undefined;
    }

    let cancelled = false;

    if (Platform.OS === 'web') {
      injectWebFontLink();
      setWebDocumentFont(dewFontFamily.web);
    } else {
      void ensureNativeFontsLoaded().then(() => {
        if (!cancelled) setDewNativeTypographyEnabled(true);
      });
    }

    return () => {
      cancelled = true;
      if (Platform.OS === 'web') {
        removeWebFontStyle();
        setWebDocumentFont(SYSTEM_WEB_FONT);
      } else {
        setDewNativeTypographyEnabled(false);
      }
    };
  }, [useDewTypography]);

  return <>{children}</>;
}
