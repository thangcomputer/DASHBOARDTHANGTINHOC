import React, { useId } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

export type DewGradientDirection = 'vertical' | 'horizontal' | 'diagonal';

interface DewGradientFillProps {
  colors: readonly string[];
  direction?: DewGradientDirection;
  borderRadius?: number;
  opacity?: number;
}

const DIRECTION_COORDS: Record<DewGradientDirection, { x1: string; y1: string; x2: string; y2: string }> = {
  vertical: { x1: '0%', y1: '0%', x2: '0%', y2: '100%' },
  horizontal: { x1: '0%', y1: '0%', x2: '100%', y2: '0%' },
  diagonal: { x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
};

const WEB_DIRECTION_DEG: Record<DewGradientDirection, string> = {
  vertical: '180deg',
  horizontal: '90deg',
  diagonal: '135deg',
};

/**
 * Tách alpha khỏi chuỗi rgba(...) hoặc hex 8 ký tự (#RRGGBBAA) để react-native-svg
 * trên iOS/Android không biến các lớp bóng mờ thành dải trắng đục.
 */
const COLOR_ALPHA_CACHE = new Map<string, { color: string; alpha: number }>();

export function parseColorWithAlpha(raw: string): { color: string; alpha: number } {
  const input = String(raw || '').trim();
  const hit = COLOR_ALPHA_CACHE.get(input);
  if (hit) return hit;

  let result: { color: string; alpha: number };
  const rgbaMatch = input.match(
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i,
  );
  if (rgbaMatch) {
    const r = Math.max(0, Math.min(255, Math.round(Number(rgbaMatch[1]))));
    const g = Math.max(0, Math.min(255, Math.round(Number(rgbaMatch[2]))));
    const b = Math.max(0, Math.min(255, Math.round(Number(rgbaMatch[3]))));
    const a = rgbaMatch[4] !== undefined ? Math.max(0, Math.min(1, Number(rgbaMatch[4]))) : 1;
    result = { color: `rgb(${r}, ${g}, ${b})`, alpha: Number.isFinite(a) ? a : 1 };
  } else {
    const hex8Match = input.match(/^#([0-9a-f]{6})([0-9a-f]{2})$/i);
    if (hex8Match) {
      const alpha = parseInt(hex8Match[2], 16) / 255;
      result = { color: `#${hex8Match[1]}`, alpha: Number.isFinite(alpha) ? alpha : 1 };
    } else {
      result = { color: input || '#22C55E', alpha: 1 };
    }
  }
  if (COLOR_ALPHA_CACHE.size < 200) {
    COLOR_ALPHA_CACHE.set(input, result);
  }
  return result;
}

/**
 * Phủ nền gradient đa điểm chuẩn 1:1 với Web CSS trên Expo Web
 * và clipping bo góc chuẩn trên iOS/Android bằng View wrapper (không dùng rx/ry trên SVG Rect).
 */
export const DewGradientFill = React.memo(function DewGradientFill({
  colors,
  direction = 'vertical',
  borderRadius = 0,
  opacity = 1,
}: DewGradientFillProps) {
  const rawId = useId();
  const gradId = `dewGrad_${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const coords = DIRECTION_COORDS[direction];
  const stops = colors.length >= 2 ? colors : [colors[0] || '#22C55E', colors[0] || '#16A34A'];

  if (Platform.OS === 'web') {
    const cssStops = stops
      .map((color, idx) => {
        const pct = stops.length === 1 ? 0 : Math.round((idx / (stops.length - 1)) * 100);
        return `${color} ${pct}%`;
      })
      .join(', ');
    return (
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          borderRadius > 0 ? { borderRadius } : null,
          opacity < 1 ? { opacity } : null,
          { backgroundImage: `linear-gradient(${WEB_DIRECTION_DEG[direction]}, ${cssStops})` } as ViewStyle,
        ]}
      />
    );
  }

  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        borderRadius > 0 ? { borderRadius, overflow: 'hidden' } : null,
      ]}
    >
      <Svg
        pointerEvents="none"
        width="100%"
        height="100%"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        style={StyleSheet.absoluteFill}
      >
        <Defs>
          <LinearGradient id={gradId} x1={coords.x1} y1={coords.y1} x2={coords.x2} y2={coords.y2}>
            {stops.map((color, idx) => {
              const offset = stops.length === 1 ? 0 : idx / (stops.length - 1);
              const parsed = parseColorWithAlpha(color);
              return (
                <Stop
                  key={`${idx}-${color}`}
                  offset={`${Math.round(offset * 100)}%`}
                  stopColor={parsed.color}
                  stopOpacity={parsed.alpha * opacity}
                />
              );
            })}
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill={`url(#${gradId})`} />
      </Svg>
    </View>
  );
});
