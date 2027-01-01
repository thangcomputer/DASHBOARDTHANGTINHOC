import React, { useContext } from 'react';
import {
  Alert as RNAlert,
  Animated as RNAnimated,
  Button as RNButton,
  Modal as RNModal,
  Platform as RNPlatform,
  RefreshControl as RNRefreshControl,
  Share as RNShare,
  StyleSheet as RNStyleSheet,
  Text as RNText,
  TextInput as RNTextInput,
} from 'react-native';
import { motionAwareAnimated, useReducedMotion } from './reactNativeMotion';
import type {
  AlertButton,
  AlertOptions,
  ButtonProps,
  ModalProps,
  RefreshControlProps,
  ShareContent,
  ShareOptions,
  TextInputProps,
  TextProps,
  TextStyle,
} from 'react-native';
import {
  translateInterpolatedParts,
  translateText,
} from './lazyTranslate';
import { dewFontFamily } from '../theme/giaSuTinHoc24hTokens';
import { getCurrentLanguage, LanguageCodeContext, type AppLanguage } from './LanguageContext';
import { dispatchAppAlert } from './appAlertBus';

export type * from 'react-native';

// Explicit runtime re-exports so React Fast Refresh never touches removed/deprecated
// React Native getters (e.g. PushNotificationIOS, InteractionManager) that crash on iOS / RN 0.88+.
export {
  AccessibilityInfo,
  ActivityIndicator,
  Appearance,
  AppRegistry,
  AppState,
  BackHandler,
  DeviceEventEmitter,
  Dimensions,
  Easing,
  FlatList,
  I18nManager,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  LayoutAnimation,
  Linking,
  LogBox,
  NativeEventEmitter,
  NativeModules,
  PanResponder,
  PermissionsAndroid,
  PixelRatio,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  SectionList,
  StatusBar,
  StyleSheet,
  Switch,
  TouchableHighlight,
  TouchableNativeFeedback,
  TouchableOpacity,
  TouchableWithoutFeedback,
  UIManager,
  Vibration,
  View,
  VirtualizedList,
  findNodeHandle,
  processColor,
  useColorScheme,
  useWindowDimensions,
} from 'react-native';

function useAppLanguage(): AppLanguage {
  const ctx = useContext(LanguageCodeContext);
  return ctx ?? getCurrentLanguage();
}

function flattenChildren(node: React.ReactNode, out: React.ReactNode[] = []): React.ReactNode[] {
  if (Array.isArray(node)) {
    for (const item of node) {
      flattenChildren(item, out);
    }
  } else if (node !== null && node !== undefined && typeof node !== 'boolean') {
    out.push(node);
  }
  return out;
}

function hasNestedOrBoolean(parts: React.ReactNode[]) {
  for (let i = 0; i < parts.length; i += 1) {
    const item = parts[i];
    if (Array.isArray(item) || item === null || item === undefined || typeof item === 'boolean') {
      return true;
    }
  }
  return false;
}

function translateChildren(children: React.ReactNode, lang: AppLanguage): React.ReactNode {
  if (lang !== 'en' || children === null || children === undefined || typeof children === 'boolean') {
    return children;
  }
  if (typeof children === 'string') {
    return translateText(children, lang);
  }
  if (typeof children === 'number') {
    return children;
  }
  if (Array.isArray(children)) {
    const flat = hasNestedOrBoolean(children) ? flattenChildren(children) : children;
    return translateInterpolatedParts(flat, lang) as React.ReactNode[];
  }
  return children;
}

export const RawText = RNText;
export const RawTextInput = RNTextInput;
export const RawAlert = RNAlert;

let dewNativeTypographyEnabled = true;

export function setDewNativeTypographyEnabled(enabled: boolean) {
  dewNativeTypographyEnabled = Boolean(enabled);
}

const MONOSPACE_FONT_RE = /mono|menlo|courier|consolas/i;
const IS_ANDROID = RNPlatform.OS === 'android';
const IS_WEB = RNPlatform.OS === 'web';

const META_FONT_STYLES: Record<'inherit' | 'regular' | 'medium' | 'semibold' | 'bold', TextStyle> = {
  inherit: IS_WEB
    ? { fontFamily: dewFontFamily.web }
    : {},
  regular: {
    ...(IS_WEB ? { fontFamily: dewFontFamily.web } : dewFontFamily.regular ? { fontFamily: dewFontFamily.regular } : {}),
    fontWeight: '400',
  },
  medium: {
    ...(IS_WEB ? { fontFamily: dewFontFamily.web } : dewFontFamily.medium ? { fontFamily: dewFontFamily.medium } : {}),
    fontWeight: IS_ANDROID ? undefined : '500',
  },
  semibold: {
    ...(IS_WEB ? { fontFamily: dewFontFamily.web } : dewFontFamily.semibold ? { fontFamily: dewFontFamily.semibold } : {}),
    fontWeight: IS_ANDROID ? undefined : '600',
  },
  bold: {
    ...(IS_WEB ? { fontFamily: dewFontFamily.web } : dewFontFamily.bold ? { fontFamily: dewFontFamily.bold } : {}),
    fontWeight: '700',
  },
};

const META_FONT_STYLES_ZERO_TRACK: Record<'inherit' | 'regular' | 'medium' | 'semibold' | 'bold', TextStyle> = {
  inherit: { ...META_FONT_STYLES.inherit, letterSpacing: 0 },
  regular: { ...META_FONT_STYLES.regular, letterSpacing: 0 },
  medium: { ...META_FONT_STYLES.medium, letterSpacing: 0 },
  semibold: { ...META_FONT_STYLES.semibold, letterSpacing: 0 },
  bold: { ...META_FONT_STYLES.bold, letterSpacing: 0 },
};

function pickDewFontStyle(
  weight: TextStyle['fontWeight'],
  fontSize?: number,
  resetTightTracking = false,
): TextStyle {
  const table = resetTightTracking ? META_FONT_STYLES_ZERO_TRACK : META_FONT_STYLES;
  const key = weight == null ? '' : String(weight);
  if (!key) return table.inherit;
  if (key === '400' || key === 'normal') return table.regular;
  if (key === '500') return table.medium;
  if (key === '600') return table.semibold;
  if (key === '700' || key === '800' || key === '900' || key === 'bold') {
    // Chuẩn Meta Facebook: chữ UI/thân dùng semibold (600) sắc nét, chỉ tiêu đề lớn >= 20px dùng bold (700)
    return typeof fontSize === 'number' && fontSize >= 20 ? table.bold : table.semibold;
  }
  return table.inherit;
}

const styleObjectMemo = new WeakMap<object, TextProps['style']>();
const styleNumberMemo = new Map<number, TextProps['style']>();

/** Chữ thường tối thiểu 12, chữ trên huy hiệu tối thiểu 11. */
function readableSize(flat?: TextStyle): TextStyle | null {
  const size = flat?.fontSize;
  if (typeof size !== 'number' || size >= 12) return null;
  const fontSize = size < 11 ? 11 : 12;
  const tight = typeof flat?.lineHeight === 'number' && flat.lineHeight < fontSize * 1.2;
  return tight ? { fontSize, lineHeight: Math.ceil(fontSize * 1.25) } : { fontSize };
}

function computeDewNativeFont(style: TextProps['style']): TextProps['style'] {
  const flat = (!Array.isArray(style) && typeof style === 'object')
    ? (style as TextStyle)
    : (RNStyleSheet.flatten(style) as TextStyle | undefined);
  if (flat?.fontFamily && MONOSPACE_FONT_RE.test(flat.fontFamily)) {
    return style;
  }
  const readable = readableSize(flat);
  const resetTightTracking = typeof flat?.letterSpacing === 'number' && flat.letterSpacing < 0;
  const hasExplicitWeight = flat?.fontWeight != null && String(flat.fontWeight) !== '';
  const hasLegacyFont = Boolean(flat?.fontFamily && !IS_WEB && flat.fontFamily.startsWith('BeVietnamPro'));
  if (!IS_WEB && !hasExplicitWeight && !resetTightTracking && !hasLegacyFont) {
    return readable ? [style, readable] : style;
  }
  const font = pickDewFontStyle(flat?.fontWeight, flat?.fontSize, resetTightTracking);
  return readable ? [style, font, readable] : [style, font];
}

function withDewNativeFont(style: TextProps['style']): TextProps['style'] {
  if (!style) return IS_WEB ? META_FONT_STYLES.inherit : style;
  if (typeof style === 'object') {
    const cached = styleObjectMemo.get(style as object);
    if (cached !== undefined) return cached;
    const computed = computeDewNativeFont(style);
    styleObjectMemo.set(style as object, computed);
    return computed;
  }
  if (typeof style === 'number') {
    const cached = styleNumberMemo.get(style);
    if (cached !== undefined) return cached;
    const computed = computeDewNativeFont(style);
    if (styleNumberMemo.size < 2000) {
      styleNumberMemo.set(style, computed);
    }
    return computed;
  }
  return computeDewNativeFont(style);
}

type TextInstance = React.ComponentRef<typeof RNText>;
type TextInputInstance = React.ComponentRef<typeof RNTextInput>;

export const Text = React.forwardRef<TextInstance, TextProps>(function TranslatedText(props, ref) {
  const lang = useAppLanguage();
  const applyMetaFont = dewNativeTypographyEnabled;
  if (lang !== 'en') {
    if (!applyMetaFont) {
      return React.createElement(RNText, ref == null ? props : { ...props, ref });
    }
    return React.createElement(
      RNText,
      { ...props, ...(ref != null ? { ref } : {}), style: withDewNativeFont(props.style) },
    );
  }
  const { children, accessibilityLabel, accessibilityHint, style, ...rest } = props;
  const nextChildren = translateChildren(children, lang);
  const nextA11yLabel =
    typeof accessibilityLabel === 'string'
      ? translateText(accessibilityLabel, lang)
      : accessibilityLabel;
  const nextA11yHint =
    typeof accessibilityHint === 'string'
      ? translateText(accessibilityHint, lang)
      : accessibilityHint;

  return React.createElement(
    RNText,
    {
      ...rest,
      ref,
      style: applyMetaFont ? withDewNativeFont(style) : style,
      accessibilityLabel: nextA11yLabel,
      accessibilityHint: nextA11yHint,
    },
    nextChildren
  );
});

export const TextInput = React.forwardRef<TextInputInstance, TextInputProps>(
  function TranslatedTextInput(props, ref) {
    const lang = useAppLanguage();
    const applyMetaFont = dewNativeTypographyEnabled;
    if (lang !== 'en') {
      if (!applyMetaFont) {
        return React.createElement(RNTextInput, ref == null ? props : { ...props, ref });
      }
      return React.createElement(
        RNTextInput,
        { ...props, ...(ref != null ? { ref } : {}), style: withDewNativeFont(props.style) },
      );
    }
    const { placeholder, accessibilityLabel, accessibilityHint, style, ...rest } = props;
    const nextPlaceholder =
      typeof placeholder === 'string'
        ? translateText(placeholder, lang)
        : placeholder;
    const nextA11yLabel =
      typeof accessibilityLabel === 'string'
        ? translateText(accessibilityLabel, lang)
        : accessibilityLabel;
    const nextA11yHint =
      typeof accessibilityHint === 'string'
        ? translateText(accessibilityHint, lang)
        : accessibilityHint;

    return React.createElement(RNTextInput, {
      ...rest,
      ref,
      style: applyMetaFont ? withDewNativeFont(style) : style,
      placeholder: nextPlaceholder,
      accessibilityLabel: nextA11yLabel,
      accessibilityHint: nextA11yHint,
    });
  }
);

const AnimatedTranslatedText = RNAnimated.createAnimatedComponent(Text);

export const Animated = {
  ...RNAnimated,
  ...motionAwareAnimated,
  Text: AnimatedTranslatedText,
};

/** Bảng trượt từ dưới lên hiện ngay khi giảm chuyển động. */
export function Modal(props: ModalProps) {
  const reducedMotion = useReducedMotion();
  return React.createElement(
    RNModal,
    reducedMotion && props.animationType === 'slide' ? { ...props, animationType: 'none' } : props,
  );
}

export const Alert = {
  ...RNAlert,
  alert(
    title: string,
    message?: string,
    buttons?: AlertButton[],
    options?: AlertOptions
  ) {
    const lang = getCurrentLanguage();
    const nextTitle = lang === 'en' && typeof title === 'string' ? translateText(title, lang) : title;
    const nextMessage = lang === 'en' && typeof message === 'string' ? translateText(message, lang) : message;
    const nextButtons = lang === 'en' && Array.isArray(buttons)
      ? buttons.map((btn) =>
          btn && typeof btn.text === 'string'
            ? { ...btn, text: translateText(btn.text, lang) }
            : btn
        )
      : buttons;
    if (dispatchAppAlert({ title: nextTitle, message: nextMessage, buttons: nextButtons, options })) {
      return;
    }
    return RNAlert.alert(nextTitle, nextMessage, nextButtons, options);
  },
};

export const Share = {
  ...RNShare,
  share(content: ShareContent, options?: ShareOptions) {
    const lang = getCurrentLanguage();
    if (lang !== 'en' || !content) {
      return RNShare.share(content, options);
    }
    const nextContent: ShareContent = {
      ...content,
      ...(typeof content.title === 'string' ? { title: translateText(content.title, lang) } : {}),
      ...('message' in content && typeof content.message === 'string'
        ? { message: translateText(content.message, lang) }
        : {}),
    };
    const nextOptions = options && typeof options.dialogTitle === 'string'
      ? { ...options, dialogTitle: translateText(options.dialogTitle, lang) }
      : options;
    return RNShare.share(nextContent, nextOptions);
  },
};

export function Button({ title, accessibilityLabel, ...rest }: ButtonProps) {
  const lang = useAppLanguage();
  const nextTitle = lang === 'en' && typeof title === 'string' ? translateText(title, lang) : title;
  const nextA11y = lang === 'en' && typeof accessibilityLabel === 'string'
    ? translateText(accessibilityLabel, lang)
    : accessibilityLabel;
  return React.createElement(RNButton, {
    ...rest,
    title: nextTitle,
    accessibilityLabel: nextA11y,
  });
}

export function RefreshControl({ title, ...rest }: RefreshControlProps) {
  const lang = useAppLanguage();
  const nextTitle = lang === 'en' && typeof title === 'string' ? translateText(title, lang) : title;
  return React.createElement(RNRefreshControl, {
    ...rest,
    title: nextTitle,
  });
}
