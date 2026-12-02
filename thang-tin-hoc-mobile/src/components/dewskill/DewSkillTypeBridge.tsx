import React, { useEffect } from 'react';
import { Platform, StyleSheet, Text, TextInput, type StyleProp, type TextStyle } from 'react-native';
import * as Font from 'expo-font';
import {
  BeVietnamPro_400Regular,
  BeVietnamPro_500Medium,
  BeVietnamPro_600SemiBold,
  BeVietnamPro_700Bold,
} from '@expo-google-fonts/be-vietnam-pro';
import { useAuth } from '../../app/AuthContext';
import { dewFontFamily } from '../../theme/dewskillTokens';

const SYSTEM_WEB_FONT =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

const WEB_LINK_ID = 'dew-be-vietnam-pro';

function injectWebFontLink() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(WEB_LINK_ID)) return;
  const link = document.createElement('link');
  link.id = WEB_LINK_ID;
  link.rel = 'stylesheet';
  link.href =
    'https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&display=swap';
  document.head.appendChild(link);
}

function setWebDocumentFont(family: string) {
  if (typeof document === 'undefined') return;
  document.documentElement.style.fontFamily = family;
  document.body.style.fontFamily = family;
}

type TextElement = React.ReactElement<{ style?: StyleProp<TextStyle> }>;
type RenderFn = (...args: unknown[]) => TextElement | null;

const TextHost = Text as typeof Text & { render?: RenderFn };
const InputHost = TextInput as typeof TextInput & { render?: RenderFn };
const originalTextRender = TextHost.render;
const originalInputRender = InputHost.render;
const originalTextDefaults = { ...((Text as { defaultProps?: object }).defaultProps || {}) };
const originalInputDefaults = { ...((TextInput as { defaultProps?: object }).defaultProps || {}) };

function resolveNativeWeightFamily(weight: TextStyle['fontWeight']): string {
  const key = weight == null ? '' : String(weight);
  if (key === '500') return dewFontFamily.medium;
  if (key === '600') return dewFontFamily.semibold;
  if (key === '700' || key === '800' || key === '900' || key === 'bold') {
    return dewFontFamily.bold;
  }
  return dewFontFamily.regular;
}

function clampWebWeight(weight: TextStyle['fontWeight']): TextStyle['fontWeight'] | undefined {
  const key = weight == null ? '' : String(weight);
  if (key === '800' || key === '900') return '700';
  return undefined;
}

function wrapRender(original: RenderFn | undefined, family: string, isWeb: boolean) {
  if (!original) return original;
  return function patched(this: unknown, ...args: unknown[]) {
    const element = original.apply(this, args);
    if (!element) return element;
    const prevStyle = element.props.style;
    const flat = StyleSheet.flatten(prevStyle) as TextStyle | undefined;
    if (isWeb) {
      const clampedWeight = clampWebWeight(flat?.fontWeight);
      return React.cloneElement(element, {
        style: [
          { fontFamily: family },
          prevStyle,
          clampedWeight ? { fontWeight: clampedWeight } : null,
        ],
      });
    }
    const nativeFamily = flat?.fontFamily || resolveNativeWeightFamily(flat?.fontWeight);
    return React.cloneElement(element, {
      style: [
        prevStyle,
        { fontFamily: nativeFamily, fontWeight: undefined },
      ],
    });
  };
}

function applyDefaultFont(
  component: { defaultProps?: { style?: unknown } },
  original: object,
  family: string | null,
) {
  if (!family) {
    component.defaultProps = { ...original };
    return;
  }
  const base = { ...original } as { style?: unknown };
  component.defaultProps = {
    ...base,
    style: [{ fontFamily: family }, base.style],
  };
}

function applyNativeTextPatch(family: string | null) {
  const isWeb = Platform.OS === 'web';
  applyDefaultFont(Text as { defaultProps?: { style?: unknown } }, originalTextDefaults, family);
  applyDefaultFont(TextInput as { defaultProps?: { style?: unknown } }, originalInputDefaults, family);
  if (family) {
    if (originalTextRender) TextHost.render = wrapRender(originalTextRender, family, isWeb);
    if (originalInputRender) InputHost.render = wrapRender(originalInputRender, family, isWeb);
    return;
  }
  if (originalTextRender) TextHost.render = originalTextRender;
  if (originalInputRender) InputHost.render = originalInputRender;
}

/**
 * Gắn Be Vietnam Pro chỉ khi học viên DewSkill đã đăng nhập.
 * Trung tâm / giảng viên giữ font hệ thống - không load file font.
 */
export function DewSkillTypeBridge({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const useDewTypography = Boolean(user);

  useEffect(() => {
    if (!useDewTypography) {
      if (Platform.OS === 'web') setWebDocumentFont(SYSTEM_WEB_FONT);
      applyNativeTextPatch(null);
      return undefined;
    }

    let cancelled = false;

    const apply = () => {
      if (cancelled) return;
      if (Platform.OS === 'web') {
        injectWebFontLink();
        setWebDocumentFont(dewFontFamily.web);
        applyNativeTextPatch(dewFontFamily.web);
        return;
      }
      applyNativeTextPatch(dewFontFamily.regular);
    };

    if (Platform.OS === 'web') {
      apply();
    } else {
      void Font.loadAsync({
        BeVietnamPro_400Regular,
        BeVietnamPro_500Medium,
        BeVietnamPro_600SemiBold,
        BeVietnamPro_700Bold,
      }).then(apply).catch(apply);
    }

    return () => {
      cancelled = true;
      if (Platform.OS === 'web') setWebDocumentFont(SYSTEM_WEB_FONT);
      applyNativeTextPatch(null);
    };
  }, [useDewTypography]);

  return <>{children}</>;
}
