import { brandScale } from '../../theme/tokens';
import React, { useState } from 'react';
import { touchSlop } from '../../utils/touchTarget';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
  type TextStyle,
} from 'react-native';
import { triggerMobileHaptic } from '../dailyPractice/useGameSounds';
import { DewButton, type DewButtonVariant } from '../giasutinhoc24h/DewButton';

export type DuoButtonVariant =
  | 'primary'   // Emerald / Lime green (Học tiếp, Bắt đầu)
  | 'secondary' // White with clean shadow (Để sau, Hủy)
  | 'accent'    // Orange (Luyện ngay, Streak)
  | 'gold'      // Gold / Yellow (XP, Rương báu, Mua)
  | 'blue'      // Blue (Meet, Video)
  | 'danger'    // Red (Thoát, Bỏ cuộc)
  | 'purple'    // Purple (Thử thách)
  | 'dark';     // Dark Slate (Khóa, Bảo mật)

export type DuoButtonSize = 'sm' | 'md' | 'lg';

interface DuoButtonProps {
  children?: React.ReactNode;
  text?: string;
  label?: string;
  icon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  variant?: DuoButtonVariant;
  size?: DuoButtonSize;
  fullWidth?: boolean;
  disabled?: boolean;
  loading?: boolean;
  /** Tắt khi hành động này tự có rung kết quả ngay sau đó. */
  haptic?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  disableDewStyle?: boolean;
}

const DEW_VARIANT_MAP: Record<DuoButtonVariant, DewButtonVariant> = {
  primary: 'primary',
  secondary: 'white',
  accent: 'orange',
  gold: 'gold',
  blue: 'blue',
  danger: 'red',
  purple: 'blue',
  dark: 'white',
};

const VARIANTS: Record<
  DuoButtonVariant,
  { face: string; bevel: string; text: string; border?: string }
> = {
  primary: {
    face: brandScale[600],
    bevel: brandScale[700],
    text: '#FFFFFF',
    border: brandScale[600],
  },
  secondary: {
    face: '#FFFFFF',
    bevel: '#CBD5E1',
    text: '#334155',
    border: '#CBD5E1',
  },
  accent: {
    face: '#B45309',
    bevel: '#B45309',
    text: '#FFFFFF',
    border: '#B45309',
  },
  gold: {
    face: '#B45309',
    bevel: '#B45309',
    text: '#FFFFFF',
    border: '#B45309',
  },
  blue: {
    face: '#0284C7',
    bevel: '#0369A1',
    text: '#FFFFFF',
    border: '#0284C7',
  },
  danger: {
    face: brandScale[600],
    bevel: brandScale[700],
    text: '#FFFFFF',
    border: brandScale[600],
  },
  purple: {
    face: '#475569',
    bevel: '#334155',
    text: '#FFFFFF',
    border: '#475569',
  },
  dark: {
    face: '#FFFFFF',
    bevel: '#CBD5E1',
    text: '#334155',
    border: '#CBD5E1',
  },
};

const SIZES: Record<
  DuoButtonSize,
  { minHeight: number; paddingHorizontal: number; fontSize: number; bevel: number; radius: number }
> = {
  sm: { minHeight: 40, paddingHorizontal: 12, fontSize: 13, bevel: 1, radius: 12 },
  md: { minHeight: 44, paddingHorizontal: 14, fontSize: 14, bevel: 1, radius: 12 },
  lg: { minHeight: 48, paddingHorizontal: 16, fontSize: 15, bevel: 1, radius: 12 },
};

export function DuoButton({
  children,
  text,
  label,
  icon,
  rightIcon,
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  disabled = false,
  loading = false,
  haptic = true,
  onPress,
  style,
  textStyle,
  accessibilityLabel,
  disableDewStyle = false,
}: DuoButtonProps) {
  const [pressed, setPressed] = useState(false);

  if (!disableDewStyle) {
    return (
      <DewButton
        haptic={haptic}
        variant={DEW_VARIANT_MAP[variant]}
        size={size}
        fullWidth={fullWidth}
        disabled={disabled}
        loading={loading}
        icon={icon}
        rightIcon={rightIcon}
        label={label}
        text={text}
        onPress={onPress}
        style={style}
        textStyle={textStyle}
        accessibilityLabel={accessibilityLabel}
      >
        {children}
      </DewButton>
    );
  }

  const contentText = label || text;

  const sizeSpec = SIZES[size];
  const variantSpec = VARIANTS[variant];

  const isDisabled = disabled || loading;
  const isPressed = pressed && !isDisabled;
  const translateY = isPressed ? 1 : 0;

  const currentFace = isDisabled ? '#E2E8F0' : variantSpec.face;
  const currentText = isDisabled ? '#94A3B8' : variantSpec.text;

  return (
    <Pressable
      hitSlop={touchSlop(sizeSpec.minHeight)}
      onPress={isDisabled ? undefined : onPress}
      onPressIn={() => {
        setPressed(true);
        if (!isDisabled && haptic) triggerMobileHaptic('light');
      }}
      onPressOut={() => setPressed(false)}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || contentText}
      style={[
        styles.buttonBase,
        {
          minHeight: sizeSpec.minHeight,
          paddingHorizontal: sizeSpec.paddingHorizontal,
          borderRadius: sizeSpec.radius,
          backgroundColor: currentFace,
          transform: [{ translateY }],
          borderWidth: 1,
          borderColor: !isDisabled ? (variantSpec.border || variantSpec.face) : '#CBD5E1',
        },
        fullWidth && styles.fullWidth,
        style,
      ]}
    >
      <View style={styles.contentRow}>
        {loading ? (
          <ActivityIndicator color={currentText} size="small" style={styles.loader} />
        ) : (
          <>
            {icon ? <View style={styles.iconLeft}>{icon}</View> : null}
            {contentText ? (
              <Text
                style={[
                  styles.buttonText,
                  { fontSize: sizeSpec.fontSize, color: currentText },
                  textStyle,
                ]}
              >
                {contentText}
              </Text>
            ) : null}
            {children}
            {rightIcon ? <View style={styles.iconRight}>{rightIcon}</View> : null}
          </>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  buttonBase: {
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  fullWidth: {
    width: '100%',
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    flexShrink: 1,
    maxWidth: '100%',
  },
  buttonText: {
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 0.2,
    flexShrink: 1,
  },
  iconLeft: {
    marginRight: 2,
  },
  iconRight: {
    marginLeft: 2,
  },
  loader: {
    marginVertical: 2,
  },
});
