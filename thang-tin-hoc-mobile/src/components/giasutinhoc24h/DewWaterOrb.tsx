import React, { useId } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { useAppTheme } from '../../theme/ThemeContext';

interface DewWaterOrbProps {
  size?: number;
  opacity?: number;
  style?: StyleProp<ViewStyle>;
}

/** Hạt giọt nước pha lê 3D (.dew-water-orb) đồng bộ 1:1 với dewskill-tokens.css trên Web App. */
export function DewWaterOrb({ size = 44, opacity = 0.85, style }: DewWaterOrbProps) {
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const orbId = `dewOrb_${safeId}`;
  const hiId = `dewOrbHi_${safeId}`;
  const rimId = `dewOrbRim_${safeId}`;
  const { isDark } = useAppTheme();

  // Trên nền tối, hạt pha lê trắng thành các đốm xám nhìn như lỗi hiển thị.
  if (isDark) return null;

  return (
    <View
      pointerEvents="none"
      style={[
        {
          width: size,
          height: size,
          opacity,
          borderRadius: size / 2,
          shadowColor: '#0F172A',
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.08,
          shadowRadius: 12,
          ...(Platform.OS === 'web'
            ? ({
              boxShadow: '0 10px 22px -6px rgba(15,23,42,0.08), 0 4px 10px -2px rgba(15,23,42,0.06)',
            } as unknown as ViewStyle)
            : {}),
        },
        style,
      ]}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id={orbId} cx="30%" cy="26%" r="72%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
            <Stop offset="24%" stopColor="#FFFFFF" stopOpacity="0.46" />
            <Stop offset="56%" stopColor="#F1F5F9" stopOpacity="0.28" />
            <Stop offset="84%" stopColor="#E2E8F0" stopOpacity="0.36" />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.72" />
          </RadialGradient>
          <RadialGradient id={hiId} cx="50%" cy="45%" r="55%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
            <Stop offset="60%" stopColor="#FFFFFF" stopOpacity="0.45" />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id={rimId} cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.75" />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle
          cx="50"
          cy="50"
          r="48"
          fill={`url(#${orbId})`}
          stroke="rgba(255,255,255,0.86)"
          strokeWidth="2.2"
        />
        <Ellipse
          cx="34"
          cy="26"
          rx="18"
          ry="10.5"
          fill={`url(#${hiId})`}
          transform="rotate(-28 34 26)"
        />
        <Ellipse
          cx="68"
          cy="78"
          rx="15"
          ry="7.5"
          fill={`url(#${rimId})`}
          transform="rotate(-22 68 78)"
        />
      </Svg>
    </View>
  );
}
