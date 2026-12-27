import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { triggerMobileHaptic } from '../dailyPractice/useGameSounds';
import { dewColors, dewFontFamily, dewGradients, dewShadows } from '../../theme/dewskillTokens';

const OUTER_LAYOUT_KEYS = new Set([
  'flex', 'flexGrow', 'flexShrink', 'flexBasis', 'alignSelf',
  'width', 'minWidth', 'maxWidth',
  'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical',
  'position', 'top', 'right', 'bottom', 'left', 'zIndex',
]);

function splitButtonStyle(rawStyle?: StyleProp<ViewStyle>): {
  outerLayout: ViewStyle;
  innerStyle: ViewStyle;
  shouldFillWidth: boolean;
} {
  const flat = (StyleSheet.flatten(rawStyle) || {}) as Record<string, unknown>;
  const outerLayout: Record<string, unknown> = {};
  const innerStyle: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(flat)) {
    if (v === undefined) continue;
    if (OUTER_LAYOUT_KEYS.has(k)) outerLayout[k] = v;
    else innerStyle[k] = v;
  }
  const hasFlexFill =
    (typeof outerLayout.flex === 'number' && outerLayout.flex > 0) ||
    (typeof outerLayout.flexGrow === 'number' && outerLayout.flexGrow > 0);
  const shouldFillWidth =
    hasFlexFill ||
    outerLayout.width !== undefined ||
    outerLayout.alignSelf === 'stretch';
  return {
    outerLayout: outerLayout as ViewStyle,
    innerStyle: innerStyle as ViewStyle,
    shouldFillWidth,
  };
}

export type DewButtonVariant =
  | 'primary'
  | 'white'
  | 'blue'
  | 'amber'
  | 'orange'
  | 'danger'
  | 'red'
  | 'gold'
  | 'ghost-danger';

export type DewButtonSize = 'xs' | 'sm' | 'md' | 'lg';

interface DewButtonProps {
  children?: React.ReactNode;
  label?: string;
  text?: string;
  icon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  variant?: DewButtonVariant;
  size?: DewButtonSize;
  fullWidth?: boolean;
  disabled?: boolean;
  loading?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  glossyHighlight?: boolean;
  flat?: boolean;
  /** Khi true, chỉ render pill đồ họa không bắt sự kiện để tránh lồng <button> trên Web. */
  decorative?: boolean;
}

const AMBER_SPEC = {
  colors: dewGradients.amber,
  solidBg: '#D97706',
  webGradient: 'none',
  webBoxShadow: '0 1px 2px rgba(15, 23, 42, 0.08)',
  textColor: '#FFFFFF',
  borderColor: '#D97706',
  bottomRimColor: 'rgba(180, 83, 9, 0.42)',
  shadowStyle: dewShadows.btnAmber,
  hasGloss: true,
};

const DANGER_SPEC = {
  colors: dewGradients.danger,
  solidBg: '#DC2626',
  webGradient: 'none',
  webBoxShadow: '0 1px 2px rgba(15, 23, 42, 0.08)',
  textColor: '#FFFFFF',
  borderColor: '#DC2626',
  bottomRimColor: 'rgba(185, 28, 28, 0.42)',
  shadowStyle: dewShadows.btnDanger,
  hasGloss: true,
};

const VARIANT_SPEC: Record<
  DewButtonVariant,
  {
    colors: readonly string[];
    solidBg: string;
    webGradient: string;
    webBoxShadow: string;
    textColor: string;
    borderColor: string;
    bottomRimColor: string;
    shadowStyle: ViewStyle;
    hasGloss: boolean;
  }
> = {
  primary: {
    colors: dewGradients.primary,
    solidBg: '#DC2626',
    webGradient: 'none',
    webBoxShadow: '0 1px 2px rgba(15, 23, 42, 0.08)',
    textColor: '#FFFFFF',
    borderColor: '#DC2626',
    bottomRimColor: 'rgba(127, 29, 29, 0.45)',
    shadowStyle: dewShadows.btnPrimary,
    hasGloss: true,
  },
  white: {
    colors: dewGradients.white,
    solidBg: '#FFFFFF',
    webGradient: 'none',
    webBoxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
    textColor: '#334155',
    borderColor: '#CBD5E1',
    bottomRimColor: 'transparent',
    shadowStyle: dewShadows.btnWhite,
    hasGloss: false,
  },
  blue: {
    colors: dewGradients.blue,
    solidBg: '#0284C7',
    webGradient: 'none',
    webBoxShadow: '0 1px 2px rgba(15, 23, 42, 0.08)',
    textColor: '#FFFFFF',
    borderColor: '#0284C7',
    bottomRimColor: 'rgba(3, 105, 161, 0.42)',
    shadowStyle: dewShadows.btnBlue,
    hasGloss: true,
  },
  amber: AMBER_SPEC,
  orange: AMBER_SPEC,
  gold: AMBER_SPEC,
  danger: DANGER_SPEC,
  red: DANGER_SPEC,
  'ghost-danger': {
    colors: ['transparent', 'transparent'],
    solidBg: 'transparent',
    webGradient: 'none',
    webBoxShadow: 'none',
    textColor: '#DC2626',
    borderColor: '#FECACA',
    bottomRimColor: 'transparent',
    shadowStyle: {},
    hasGloss: false,
  },
};

const SIZE_SPEC: Record<
  DewButtonSize,
  { minHeight: number; paddingHorizontal: number; paddingVertical: number; fontSize: number }
> = {
  xs: { minHeight: 32, paddingHorizontal: 9, paddingVertical: 5, fontSize: 11.5 },
  sm: { minHeight: 35, paddingHorizontal: 11, paddingVertical: 6, fontSize: 12.5 },
  md: { minHeight: 38, paddingHorizontal: 14, paddingVertical: 7, fontSize: 13 },
  lg: { minHeight: 40, paddingHorizontal: 16, paddingVertical: 8, fontSize: 14 },
};

/**
 * Button dùng chung phẳng, đồng bộ kiểu nút trên Web.
 */
export function DewButton({
  children,
  label,
  text,
  icon,
  rightIcon,
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  disabled = false,
  loading = false,
  onPress,
  style,
  textStyle,
  accessibilityLabel,
  glossyHighlight = true,
  flat = true,
  decorative = false,
}: DewButtonProps) {
  const [pressed, setPressed] = useState(false);
  const pressAnim = useRef(new Animated.Value(0)).current;
  const spec = VARIANT_SPEC[variant];
  const sizeSpec = SIZE_SPEC[size];
  const displayText = label || text;
  const isDisabled = disabled || loading;
  const isGhost = variant === 'ghost-danger';
  const uniformBorderWidth = 1;
  const animatePress = (toValue: number) => {
    Animated.spring(pressAnim, {
      toValue,
      friction: 6,
      tension: 260,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  };
  const pressTransformStyle = {
    transform: [
      { scale: pressAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 0.985] }) },
    ],
  };

  const contentInner = (
    <View style={styles.contentRow}>
      {loading ? (
        <ActivityIndicator size="small" color={isDisabled ? '#94A3B8' : spec.textColor} />
      ) : (
        <>
          {icon ? <View style={styles.iconWrap}>{icon}</View> : null}
          {displayText ? (
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                {
                  fontSize: sizeSpec.fontSize,
                  color: isDisabled ? '#94A3B8' : spec.textColor,
                },
                variant === 'gold' && !isDisabled ? styles.labelGold : null,
                textStyle,
              ]}
            >
              {displayText}
            </Text>
          ) : null}
          {children}
          {rightIcon ? <View style={styles.iconWrap}>{rightIcon}</View> : null}
        </>
      )}
    </View>
  );

  const { outerLayout, innerStyle, shouldFillWidth } = splitButtonStyle(style);
  const stretchInner = fullWidth || shouldFillWidth;

  if (Platform.OS === 'web') {
    const webStyle = [
      styles.webBase,
      {
        minHeight: sizeSpec.minHeight,
        paddingHorizontal: sizeSpec.paddingHorizontal,
        paddingVertical: sizeSpec.paddingVertical,
        borderWidth: uniformBorderWidth,
        borderColor: isDisabled ? '#CBD5E1' : spec.borderColor,
        backgroundColor: isDisabled ? '#E2E8F0' : spec.solidBg,
      },
      !isDisabled && !isGhost
        ? ({
          boxShadow: flat ? 'none' : spec.webBoxShadow,
        } as ViewStyle)
        : null,
      stretchInner && styles.fullWidth,
      isDisabled && styles.disabled,
      pressed && !isDisabled && !flat && styles.pressed,
      innerStyle,
      styles.pillRadius,
    ];
    const webGloss = !flat && !isDisabled && glossyHighlight && spec.hasGloss ? (
      <View
        pointerEvents="none"
        style={[
          styles.webGlossOverlay,
          {
            backgroundImage: 'linear-gradient(180deg, rgba(255, 255, 255, 0.38) 0%, rgba(255, 255, 255, 0) 100%)',
          } as ViewStyle,
        ]}
      />
    ) : null;
    const webRim = !flat && !isDisabled && !isGhost && spec.bottomRimColor !== 'transparent' ? (
      <View pointerEvents="none" style={[styles.bottomRim, { backgroundColor: spec.bottomRimColor }]} />
    ) : null;

    if (decorative) {
      return (
        <View pointerEvents="none" style={[outerLayout, ...webStyle]}>
          {webGloss}
          {webRim}
          {contentInner}
        </View>
      );
    }

    return (
      <Animated.View style={[fullWidth && styles.fullWidth, outerLayout, !isDisabled && !flat && pressTransformStyle]}>
        <Pressable
          onPress={isDisabled ? undefined : onPress}
          onPressIn={() => {
            setPressed(true);
            if (!isDisabled) {
              animatePress(1);
              triggerMobileHaptic('light');
            }
          }}
          onPressOut={() => {
            setPressed(false);
            animatePress(0);
          }}
          disabled={isDisabled}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel || displayText}
          accessibilityState={{ disabled: isDisabled }}
          style={webStyle}
        >
          {webGloss}
          {webRim}
          {contentInner}
        </Pressable>
      </Animated.View>
    );
  }

  const nativeOuterStyle = [
    styles.nativeOuter,
    !flat && !isDisabled && !isGhost && spec.shadowStyle,
    !isGhost && { backgroundColor: isDisabled ? '#E2E8F0' : spec.solidBg },
    stretchInner && styles.fullWidth,
    isDisabled && styles.disabled,
    pressed && !isDisabled && !flat && styles.pressed,
    innerStyle,
    styles.pillRadius,
  ];
  const nativeInnerContent = (
    <View
      style={[
        styles.nativeInner,
        {
          minHeight: sizeSpec.minHeight,
          paddingHorizontal: sizeSpec.paddingHorizontal,
          paddingVertical: sizeSpec.paddingVertical,
          borderWidth: uniformBorderWidth,
          borderColor: isDisabled ? '#CBD5E1' : spec.borderColor,
          backgroundColor: isDisabled ? '#E2E8F0' : spec.solidBg,
        },
      ]}
    >
      {!flat && !isDisabled && !isGhost && glossyHighlight && spec.hasGloss ? (
        <View
          pointerEvents="none"
          style={[styles.nativeGlossOverlay, { backgroundColor: 'rgba(255, 255, 255, 0.28)' }]}
        />
      ) : null}
      {!flat && !isDisabled && !isGhost && spec.bottomRimColor !== 'transparent' ? (
        <View pointerEvents="none" style={[styles.bottomRim, { backgroundColor: spec.bottomRimColor }]} />
      ) : null}
      {contentInner}
    </View>
  );

  if (decorative) {
    return (
      <View pointerEvents="none" style={[outerLayout, ...nativeOuterStyle]}>
        {nativeInnerContent}
      </View>
    );
  }

  return (
    <Animated.View style={[fullWidth && styles.fullWidth, outerLayout, !isDisabled && !flat && pressTransformStyle]}>
      <Pressable
        onPress={isDisabled ? undefined : onPress}
        onPressIn={() => {
          setPressed(true);
          if (!isDisabled) {
            animatePress(1);
            triggerMobileHaptic('light');
          }
        }}
        onPressOut={() => {
          setPressed(false);
          animatePress(0);
        }}
        disabled={isDisabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || displayText}
        accessibilityState={{ disabled: isDisabled }}
        style={nativeOuterStyle}
      >
        {nativeInnerContent}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pillRadius: {
    borderRadius: 10,
  },
  webBase: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    cursor: 'pointer' as never,
  },
  nativeOuter: {
    borderRadius: 10,
  },
  nativeInner: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  fullWidth: {
    width: '100%',
  },
  disabled: {
    opacity: 0.62,
  },
  pressed: {
    transform: [{ translateY: 1 }],
  },
  webGlossOverlay: {
    position: 'absolute',
    top: 3,
    left: 10,
    right: 10,
    height: '44%',
    borderRadius: 9999,
  },
  nativeGlossOverlay: {
    position: 'absolute',
    top: 3,
    left: 10,
    right: 10,
    height: '44%',
    borderRadius: 9999,
    overflow: 'hidden',
  },
  bottomRim: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
  },
  contentRow: {
    zIndex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    flexShrink: 1,
    maxWidth: '100%',
  },
  label: {
    ...(Platform.OS === 'web'
      ? { fontFamily: dewFontFamily.web }
      : dewFontFamily.semibold
        ? { fontFamily: dewFontFamily.semibold }
        : {}),
    fontWeight: Platform.OS === 'android' ? undefined : '600',
    letterSpacing: 0,
    textAlign: 'center',
    flexShrink: 1,
  },
  labelGold: {
    fontWeight: '600',
  },
  iconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
