import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useAppTheme } from '../theme/ThemeContext';
import Svg, { Circle, Ellipse, G, Line, Path, Polygon, Rect } from 'react-native-svg';

/**
 * Họa tiết trang trí nền góc cho Banner chào mừng Mobile App (react-native-svg).
 */
export function SeasonalBannerDecor({
  patternType = 'normal',
  ringColor = 'rgba(16, 185, 129, 0.14)',
  ringFill = 'rgba(220, 252, 231, 0.36)',
  isLight = false,
}: {
  patternType?: string;
  ringColor?: string;
  ringFill?: string;
  isLight?: boolean;
}) {
  // Nền tối: mặt vòng tròn chỉ hơi sáng để không che câu trích dẫn nằm đè lên.
  const discFill = useAppTheme().theme === 'dark' ? 'rgba(255, 255, 255, 0.06)' : ringFill;
  const flakeColor = isLight ? '#64748B' : '#FFFFFF';
  return (
    <View pointerEvents="none" style={styles.layer}>
      <Svg width="100%" height="100%" viewBox="0 0 360 190" preserveAspectRatio="xMaxYMid slice">
        {/* Vòng tròn đồng tâm mềm mại phía sau hình minh họa */}
        <Circle cx="308" cy="94" r="68" fill="none" stroke={ringColor} strokeWidth="10" />
        <Circle cx="308" cy="94" r="46" fill={discFill} stroke={ringColor} strokeWidth="1.5" />

        {patternType === 'normal' ? (
          <G>
            <Circle cx="46" cy="24" r="24" fill={isLight ? '#10B981' : '#FFFFFF'} fillOpacity={0.07} />
          </G>
        ) : null}

        {patternType === 'tet' ? (
          <G>
            <Circle cx="305" cy="64" r="46" fill="#FDE047" fillOpacity={0.18} />
            <Circle cx="305" cy="64" r="34" fill="none" stroke="#FDE68A" strokeOpacity={0.34} strokeWidth="1.8" strokeDasharray="4 3" />
            <Path d="M210,0 Q248,26 286,20 T346,40" fill="none" stroke="#78350F" strokeOpacity={0.45} strokeWidth="2.4" strokeLinecap="round" />
            {[
              [234, 18, 7],
              [262, 24, 8],
              [286, 16, 6],
            ].map(([cx, cy, r], idx) => (
              <G key={idx}>
                <Circle cx={cx} cy={cy - r * 0.5} r={r * 0.45} fill="#FDE047" fillOpacity={0.85} />
                <Circle cx={cx + r * 0.48} cy={cy} r={r * 0.45} fill="#FACC15" fillOpacity={0.85} />
                <Circle cx={cx} cy={cy + r * 0.5} r={r * 0.45} fill="#FDE047" fillOpacity={0.85} />
                <Circle cx={cx - r * 0.48} cy={cy} r={r * 0.45} fill="#FACC15" fillOpacity={0.85} />
                <Circle cx={cx} cy={cy} r={r * 0.25} fill="#B45309" fillOpacity={0.7} />
              </G>
            ))}
            <Line x1="338" y1="0" x2="338" y2="28" stroke="#FDE68A" strokeOpacity={0.6} strokeWidth="1.2" />
            <Ellipse cx="338" cy="40" rx="10" ry="12" fill="#991B1B" fillOpacity={0.65} stroke="#FDE047" strokeOpacity={0.65} strokeWidth="1.2" />
            <Rect x="333" y="26" width="10" height="3" rx="1" fill="#FACC15" fillOpacity={0.8} />
            <Rect x="333" y="51" width="10" height="3" rx="1" fill="#FACC15" fillOpacity={0.8} />
          </G>
        ) : null}

        {patternType === 'snow' ? (
          <G>
            <Path d="M0,174 Q95,152 195,168 T360,160 L360,190 L0,190 Z" fill="#FFFFFF" fillOpacity={0.12} />
            {[
              [250, 26, 9],
              [332, 34, 11],
              [288, 152, 8],
              [66, 154, 7],
            ].map(([cx, cy, r], idx) => (
              <G key={idx} stroke={flakeColor} strokeOpacity={0.32} strokeWidth="1.4" strokeLinecap="round">
                <Line x1={cx - r} y1={cy} x2={cx + r} y2={cy} />
                <Line x1={cx} y1={cy - r} x2={cx} y2={cy + r} />
                <Line x1={cx - r * 0.65} y1={cy - r * 0.65} x2={cx + r * 0.65} y2={cy + r * 0.65} />
                <Line x1={cx - r * 0.65} y1={cy + r * 0.65} x2={cx + r * 0.65} y2={cy - r * 0.65} />
              </G>
            ))}
            <Circle cx="188" cy="24" r="2.2" fill="#FFFFFF" fillOpacity={0.45} />
            <Circle cx="222" cy="54" r="1.8" fill="#FFFFFF" fillOpacity={0.38} />
            <Circle cx="268" cy="16" r="2" fill="#FFFFFF" fillOpacity={0.42} />
          </G>
        ) : null}

        {patternType === 'fireworks' ? (
          <G opacity={0.36}>
            {[
              [248, 34, 18, '#FDE047'],
              [330, 32, 14, '#BAE6FD'],
            ].map(([cx, cy, r, color], idx) => (
              <G key={idx}>
                {Array.from({ length: 8 }).map((_, rayIdx) => {
                  const angle = (rayIdx * Math.PI * 2) / 8;
                  const x1 = Number(cx) + Math.cos(angle) * (Number(r) * 0.35);
                  const y1 = Number(cy) + Math.sin(angle) * (Number(r) * 0.35);
                  const x2 = Number(cx) + Math.cos(angle) * Number(r);
                  const y2 = Number(cy) + Math.sin(angle) * Number(r);
                  return (
                    <Line
                      key={rayIdx}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={String(color)}
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  );
                })}
              </G>
            ))}
          </G>
        ) : null}

        {patternType === 'blossom' ? (
          <G opacity={0.38}>
            <Circle cx="308" cy="64" r="44" fill="#FFFFFF" fillOpacity={0.18} />
            {[
              [244, 28, 8],
              [336, 26, 9],
            ].map(([cx, cy, r], idx) => (
              <G key={idx}>
                <Circle cx={cx} cy={cy - r * 0.5} r={r * 0.45} fill="#FBCFE8" />
                <Circle cx={cx + r * 0.5} cy={cy} r={r * 0.45} fill="#FDF2F8" />
                <Circle cx={cx} cy={cy + r * 0.5} r={r * 0.45} fill="#FBCFE8" />
                <Circle cx={cx - r * 0.5} cy={cy} r={r * 0.45} fill="#FDF2F8" />
                <Circle cx={cx} cy={cy} r={r * 0.24} fill="#FDE047" />
              </G>
            ))}
          </G>
        ) : null}

        {patternType === 'star' ? (
          <G>
            <Circle cx="312" cy="64" r="46" fill="#FACC15" fillOpacity={0.16} />
            <Polygon
              points="250,16 254,28 267,28 256,35 260,47 250,40 240,47 244,35 233,28 246,28"
              fill="#FACC15"
              fillOpacity={0.34}
            />
          </G>
        ) : null}

        {patternType === 'lantern' ? (
          <G>
            <Circle cx="326" cy="34" r="20" fill="#FDE047" fillOpacity={0.34} />
            <Circle cx="333" cy="30" r="16" fill="#312E81" fillOpacity={0.35} />
            <Circle cx="242" cy="24" r="2" fill="#FDE68A" fillOpacity={0.65} />
            <Circle cx="272" cy="14" r="1.6" fill="#FFFFFF" fillOpacity={0.55} />
          </G>
        ) : null}

        {patternType === 'gentleman' ? (
          <G>
            <Circle cx="312" cy="64" r="46" fill="#60A5FA" fillOpacity={0.14} />
            <Circle cx="312" cy="64" r="32" fill="none" stroke="#93C5FD" strokeOpacity={0.25} strokeWidth="1.6" />
          </G>
        ) : null}

        {patternType === 'teacher' ? (
          <G>
            <Circle cx="312" cy="64" r="44" fill="#FDE68A" fillOpacity={0.18} />
            <Circle cx="244" cy="26" r="6" fill="#FEF3C7" fillOpacity={0.36} />
            <Circle cx="336" cy="28" r="5" fill="#FDE68A" fillOpacity={0.36} />
          </G>
        ) : null}

        {patternType === 'culture' ? (
          <G>
            <Circle cx="312" cy="64" r="44" fill="#BAE6FD" fillOpacity={0.2} />
            <Path d="M210,168 Q260,148 310,164 T360,156" fill="none" stroke="#E0F2FE" strokeOpacity={0.3} strokeWidth="2" />
          </G>
        ) : null}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: 'hidden',
    borderRadius: 24,
  },
});
