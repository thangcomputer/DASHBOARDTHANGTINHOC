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
import { DewGradientFill } from './DewGradientFill';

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
  /** Khi true, chỉ render pill đồ họa không bắt sự kiện để tránh lồng <button> trên Web. */
  decorative?: boolean;
}

const AMBER_SPEC = {
  colors: dewGradients.amber,
  solidBg: dewColors.amber600,
  webGradient: 'linear-gradient(180deg, #FACC15 0%, #F59E0B 55%, #D97706 100%)',
  webBoxShadow: '0 5px 14px rgba(217, 119, 6, 0.28), inset 0 1.5px 0 rgba(255, 255, 255, 0.45)',
  textColor: '#FFFFFF',
  borderColor: 'rgba(255, 255, 255, 0.34)',
  bottomRimColor: 'rgba(180, 83, 9, 0.42)',
  shadowStyle: dewShadows.btnAmber,
  hasGloss: true,
};

const DANGER_SPEC = {
  colors: dewGradients.danger,
  solidBg: dewColors.danger600,
  webGradient: 'linear-gradient(180deg, #F87171 0%, #EF4444 55%, #DC2626 100%)',
  webBoxShadow: '0 6px 16px rgba(220, 38, 38, 0.26), inset 0 1.5px 0 rgba(255, 255, 255, 0.45)',
  textColor: '#FFFFFF',
  borderColor: 'rgba(255, 255, 255, 0.34)',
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
    solidBg: dewColors.primary600,
    webGradient: 'linear-gradient(180deg, #DC2626 0%, #B91C1C 48%, #991B1B 100%)',
    webBoxShadow: '0 4px 12px rgba(153, 27, 27, 0.24), inset 0 1.5px 0 rgba(255, 255, 255, 0.32)',
    textColor: '#FFFFFF',
    borderColor: 'rgba(255, 255, 255, 0.34)',
    bottomRimColor: 'rgba(127, 29, 29, 0.45)',
    shadowStyle: dewShadows.btnPrimary,
    hasGloss: true,
  },
  white: {
    colors: dewGradients.white,
    solidBg: dewColors.surfaceSolid,
    webGradient: 'linear-gradient(180deg, #FFFFFF 0%, #F8FAFC 100%)',
    webBoxShadow: '0 4px 12px rgba(15, 23, 42, 0.08), inset 0 1.5px 0 #FFFFFF',
    textColor: '#0F172A',
    borderColor: '#CBD5E1',
    bottomRimColor: 'rgba(15, 23, 42, 0.08)',
    shadowStyle: dewShadows.btnWhite,
    hasGloss: false,
  },
  blue: {
    colors: dewGradients.blue,
    solidBg: dewColors.blue600,
    webGradient: 'linear-gradient(180deg, #38BDF8 0%, #0EA5E9 52%, #0284C7 100%)',
    webBoxShadow: '0 5px 14px rgba(2, 132, 199, 0.28), inset 0 1.5px 0 rgba(255, 255, 255, 0.45)',
    textColor: '#FFFFFF',
    borderColor: 'rgba(255, 255, 255, 0.34)',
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
    textColor: dewColors.danger600,
    borderColor: 'rgba(239, 68, 68, 0.25)',
    bottomRimColor: 'transparent',
    shadowStyle: {},
    hasGloss: false,
  },
};

const SIZE_SPEC: Record<
  DewButtonSize,
  { minHeight: number; paddingHorizontal: number; paddingVertical: number; fontSize: number }
> = {
  xs: { minHeight: 34, paddingHorizontal: 14, paddingVertical: 6, fontSize: 12 },
  sm: { minHeight: 38, paddingHorizontal: 16, paddingVertical: 8, fontSize: 14 },
  md: { minHeight: 44, paddingHorizontal: 20, paddingVertical: 10, fontSize: 16 },
  lg: { minHeight: 50, paddingHorizontal: 24, paddingVertical: 12, fontSize: 16 },
};

/**
 * Nút Giọt Nước 3D (Dewdrop Glossy Pill) khớp chuẩn pixel với .dew-btn-* trên Web DewSkill.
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
      { translateY: pressAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 2.5] }) },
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
          backgroundImage: spec.webGradient,
          boxShadow: spec.webBoxShadow,
        } as ViewStyle)
        : null,
      fullWidth && styles.fullWidth,
      isDisabled && styles.disabled,
      pressed && !isDisabled && styles.pressed,
      style,
      styles.pillRadius,
    ];
    const webGloss = !isDisabled && glossyHighlight && spec.hasGloss ? (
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

    if (decorative) {
      return (
        <View pointerEvents="none" style={webStyle}>
          {webGloss}
          {contentInner}
        </View>
      );
    }

    return (
      <Animated.View style={[fullWidth && styles.fullWidth, !isDisabled && pressTransformStyle]}>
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
          {contentInner}
        </Pressable>
      </Animated.View>
    );
  }

  const nativeOuterStyle = [
    styles.nativeOuter,
    !isDisabled && !isGhost && spec.shadowStyle,
    !isGhost && { backgroundColor: isDisabled ? '#E2E8F0' : spec.solidBg },
    fullWidth && styles.fullWidth,
    isDisabled && styles.disabled,
    pressed && !isDisabled && styles.pressed,
    style,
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
      {!isDisabled && !isGhost ? (
        <>
          <DewGradientFill colors={spec.colors} direction="vertical" borderRadius={9999} />
          {glossyHighlight && spec.hasGloss ? (
            <View pointerEvents="none" style={styles.nativeGlossOverlay}>
              <DewGradientFill
                colors={['rgba(255, 255, 255, 0.38)', 'rgba(255, 255, 255, 0)']}
                direction="vertical"
                borderRadius={9999}
              />
            </View>
          ) : null}
        </>
      ) : null}
      {contentInner}
    </View>
  );

  if (decorative) {
    return (
      <View pointerEvents="none" style={nativeOuterStyle}>
        {nativeInnerContent}
      </View>
    );
  }

  return (
    <Animated.View style={[fullWidth && styles.fullWidth, !isDisabled && pressTransformStyle]}>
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
    borderRadius: 9999,
  },
  webBase: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 9999,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    cursor: 'pointer' as never,
  },
  nativeOuter: {
    borderRadius: 9999,
  },
  nativeInner: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 9999,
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
