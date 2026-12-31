import { brandScale } from '../../theme/tokens';
import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

export type CtaArrowBadgeSize = 'xs' | 'sm' | 'md' | 'lg';
export type CtaArrowBadgeTone =
  | 'solid'
  | 'emerald'
  | 'emerald-soft'
  | 'amber'
  | 'red'
  | 'sky'
  | 'slate';

const SIZE_MAP: Record<CtaArrowBadgeSize, { box: number; icon: number }> = {
  xs: { box: 16, icon: 8.5 },
  sm: { box: 18, icon: 9.5 },
  md: { box: 22, icon: 11.5 },
  lg: { box: 24, icon: 12.5 },
};

const TONE_MAP: Record<CtaArrowBadgeTone, { bg: string; fg: string }> = {
  solid: { bg: 'rgba(0, 0, 0, 0.22)', fg: '#FFFFFF' },
  emerald: { bg: '#16A34A', fg: '#FFFFFF' },
  'emerald-soft': { bg: 'rgba(22, 163, 74, 0.16)', fg: '#15803D' },
  amber: { bg: 'rgba(120, 53, 15, 0.24)', fg: '#FFFFFF' },
  red: { bg: 'rgba(198, 40, 40, 0.14)', fg: brandScale[700] },
  sky: { bg: 'rgba(2, 132, 199, 0.16)', fg: '#0369A1' },
  slate: { bg: 'rgba(15, 23, 42, 0.10)', fg: '#334155' },
};

interface CtaArrowBadgeProps {
  size?: CtaArrowBadgeSize;
  tone?: CtaArrowBadgeTone;
  direction?: 'right' | 'left';
  style?: StyleProp<ViewStyle>;
}

/**
 * Biểu tượng mũi tên tròn chuyên nghiệp (vòng tròn đậm + tam giác bo góc)
 * đồng bộ 100% giữa Web App và Mobile App.
 */
export function CtaArrowBadge({
  size = 'md',
  tone = 'solid',
  direction = 'right',
  style,
}: CtaArrowBadgeProps) {
  const dim = SIZE_MAP[size] || SIZE_MAP.md;
  const palette = TONE_MAP[tone] || TONE_MAP.solid;
  const isLeft = direction === 'left';

  return (
    <View
      pointerEvents="none"
      style={[
        styles.circle,
        {
          width: dim.box,
          height: dim.box,
          borderRadius: dim.box / 2,
          backgroundColor: palette.bg,
        },
        style,
      ]}
    >
      <View
        style={
          isLeft
            ? { transform: [{ translateX: -0.5 }, { rotate: '180deg' }] }
            : { transform: [{ translateX: 0.75 }] }
        }
      >
        <Svg width={dim.icon} height={dim.icon} viewBox="0 0 24 24" fill="none">
          <Path
            d="M8.5 6.35C8.5 5.45 9.48 4.9 10.25 5.38L18.1 10.28C18.82 10.73 18.82 11.77 18.1 12.22L10.25 17.12C9.48 17.6 8.5 17.05 8.5 16.15V6.35Z"
            fill={palette.fg}
          />
        </Svg>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});

export default CtaArrowBadge;
