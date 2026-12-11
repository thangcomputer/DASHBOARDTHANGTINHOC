import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { setDewNativeTypographyEnabled } from '../../i18n/reactNativeTranslated';
import { dewFontFamily } from '../../theme/dewskillTokens';

const WEB_STYLE_ID = 'lms-facebook-font';

/**
 * Mọi tài khoản dùng font hệ thống giống Facebook:
 * web là Segoe UI / Helvetica, iOS là San Francisco, Android là Roboto.
 */
export function DewSkillTypeBridge({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    setDewNativeTypographyEnabled(false);
    if (Platform.OS !== 'web' || typeof document === 'undefined') return undefined;

    document.getElementById('dew-be-vietnam-pro')?.remove();
    document.getElementById('dew-be-vietnam-pro-css')?.remove();

    if (!document.getElementById(WEB_STYLE_ID)) {
      const style = document.createElement('style');
      style.id = WEB_STYLE_ID;
      style.textContent = `html, body, input, textarea, button, select { font-family: ${dewFontFamily.web}; }`;
      document.head.appendChild(style);
    }
    document.documentElement.style.fontFamily = dewFontFamily.web;
    document.body.style.fontFamily = dewFontFamily.web;

    return () => {
      document.getElementById(WEB_STYLE_ID)?.remove();
    };
  }, []);

  return <>{children}</>;
}
