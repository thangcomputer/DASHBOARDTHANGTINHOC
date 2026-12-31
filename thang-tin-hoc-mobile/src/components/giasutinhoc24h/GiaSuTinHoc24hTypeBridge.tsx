import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { setDewNativeTypographyEnabled } from '../../i18n/reactNativeTranslated';
import { dewFontFamily } from '../../theme/giaSuTinHoc24hTokens';

const WEB_STYLE_ID = 'lms-facebook-font';

/**
 * Đồng bộ hệ font Meta Facebook cho toàn bộ ứng dụng mobile:
 * - Web: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif
 * - iOS: San Francisco (native System font)
 * - Android: Roboto (sans-serif / sans-serif-medium)
 */
export function GiaSuTinHoc24hTypeBridge({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    setDewNativeTypographyEnabled(true);
    if (Platform.OS !== 'web' || typeof document === 'undefined') return undefined;

    document.getElementById('dew-be-vietnam-pro')?.remove();
    document.getElementById('dew-be-vietnam-pro-css')?.remove();

    const fontLink = document.createElement('link');
    fontLink.id = 'dew-be-vietnam-pro';
    fontLink.rel = 'stylesheet';
    fontLink.href = 'https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&display=swap';
    document.head.appendChild(fontLink);

    let style = document.getElementById(WEB_STYLE_ID) as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement('style');
      style.id = WEB_STYLE_ID;
      document.head.appendChild(style);
    }
    style.textContent = [
      `html, body, #root, #root div, #root span, #root p, #root a, #root button, #root input, #root textarea, #root select, [dir="auto"] { font-family: ${dewFontFamily.web}; font-optical-sizing: none; }`,
      'html, body { -webkit-font-smoothing: auto; -moz-osx-font-smoothing: auto; text-rendering: optimizeLegibility; }',
    ].join('\n');
    document.documentElement.style.fontFamily = dewFontFamily.web;
    document.body.style.fontFamily = dewFontFamily.web;

    return () => {
      document.getElementById(WEB_STYLE_ID)?.remove();
    };
  }, []);

  return <>{children}</>;
}
