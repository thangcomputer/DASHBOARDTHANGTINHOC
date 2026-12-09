import React, { useEffect, useId, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  Polygon,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import {
  useHolidayAvatarFrame,
  type MobileHolidayAvatarFrame,
} from '../utils/holidayAvatarFrames';

export type HolidayAvatarFrameProps = {
  size: number;
  frame?: MobileHolidayAvatarFrame | null;
  previewFrame?: string | null;
  enabled?: boolean;
};

function MaiBlossom({ cx, cy, r = 6, fill = '#FACC15', center = '#B91C1C' }: {
  cx: number;
  cy: number;
  r?: number;
  fill?: string;
  center?: string;
}) {
  const petals = [0, 72, 144, 216, 288];
  return (
    <G x={cx} y={cy}>
      {petals.map((deg) => (
        <Ellipse
          key={deg}
          cx={0}
          cy={-r * 0.62}
          rx={r * 0.42}
          ry={r * 0.56}
          fill={fill}
          stroke="#B45309"
          strokeWidth={0.45}
          rotation={deg}
        />
      ))}
      <Circle cx={0} cy={0} r={r * 0.28} fill={center} />
    </G>
  );
}

function LotusFlower({ cx, cy, scale = 1 }: { cx: number; cy: number; scale?: number }) {
  return (
    <G x={cx} y={cy} scale={scale}>
      <Ellipse cx={-7} cy={4} rx={5.5} ry={2.4} fill="#15803D" rotation={-18} originX={-7} originY={4} />
      <Ellipse cx={7} cy={4} rx={5.5} ry={2.4} fill="#15803D" rotation={18} originX={7} originY={4} />
      <Ellipse cx={-5.5} cy={-1} rx={4.2} ry={6.5} fill="#F472B6" stroke="#BE185D" strokeWidth={0.6} rotation={-34} originX={-5.5} originY={-1} />
      <Ellipse cx={5.5} cy={-1} rx={4.2} ry={6.5} fill="#F472B6" stroke="#BE185D" strokeWidth={0.6} rotation={34} originX={5.5} originY={-1} />
      <Ellipse cx={-2.8} cy={-2.4} rx={4} ry={7.2} fill="#F9A8D4" stroke="#DB2777" strokeWidth={0.6} rotation={-16} originX={-2.8} originY={-2.4} />
      <Ellipse cx={2.8} cy={-2.4} rx={4} ry={7.2} fill="#F9A8D4" stroke="#DB2777" strokeWidth={0.6} rotation={16} originX={2.8} originY={-2.4} />
      <Ellipse cx={0} cy={-3.5} rx={4.2} ry={8.2} fill="#FCE7F3" stroke="#DB2777" strokeWidth={0.65} />
      <Circle cx={0} cy={-1} r={2.2} fill="#FACC15" />
    </G>
  );
}

function VietnamFlagOrnament({ x, y, uid }: { x: number; y: number; uid: string }) {
  return (
    <G x={x} y={y} rotation={6}>
      <Rect x={-1.5} y={-14} width={2.8} height={31} rx={1.4} fill={`url(#${uid}-trim)`} stroke="#78350F" strokeWidth={0.5} />
      <Circle cx={0} cy={-15} r={2.4} fill="#FDE047" stroke="#92400E" strokeWidth={0.55} />
      <Path
        d="M1.2,-12.5 C7,-14.5 14,-10.5 21,-12.5 L21,1.8 C14,3.8 7,-0.2 1.2,1.8 Z"
        fill="#DC2626"
        stroke="#991B1B"
        strokeWidth={0.7}
      />
      <Polygon
        points="11,-8.5 12.2,-5.2 15.6,-5.2 12.8,-3.1 13.9,0.2 11,-1.8 8.1,0.2 9.2,-3.1 6.4,-5.2 9.8,-5.2"
        fill="#FACC15"
      />
    </G>
  );
}

function SparkleStar({ cx, cy, r = 4.5, fill = '#FDE047' }: {
  cx: number;
  cy: number;
  r?: number;
  fill?: string;
}) {
  return (
    <Path
      d={`M ${cx} ${cy - r} Q ${cx} ${cy} ${cx + r} ${cy} Q ${cx} ${cy} ${cx} ${cy + r} Q ${cx} ${cy} ${cx - r} ${cy} Q ${cx} ${cy} ${cx} ${cy - r} Z`}
      fill={fill}
      stroke="#B45309"
      strokeWidth={0.4}
    />
  );
}

function MobileHolidayOrnaments({ ornamentType, uid }: { ornamentType: string; uid: string }) {
  switch (ornamentType) {
    case 'tet-duong-lich':
      return (
        <G>
          <G x={26} y={24} rotation={-28}>
            <Polygon points="0,-16 -10,8 10,8" fill={`url(#${uid}-trim)`} stroke="#92400E" strokeWidth={0.8} />
            <Path d="M-5.5,-3 L6,-1 M-7.8,3 L8.2,4.5" stroke="#0284C7" strokeWidth={1.6} strokeLinecap="round" />
            <Circle cx={0} cy={-16.5} r={3} fill="#FFFFFF" stroke="#D97706" strokeWidth={0.6} />
          </G>
          <SparkleStar cx={99} cy={99} r={6.5} fill="#FEF08A" />
          <SparkleStar cx={108} cy={88} r={4} fill="#7DD3FC" />
          <SparkleStar cx={87} cy={109} r={3.8} fill="#FDE047" />
        </G>
      );

    case 'tet-nguyen-dan':
      return (
        <G>
          <Path d="M12,35 Q24,22 39,14" stroke="#78350F" strokeWidth={2.4} strokeLinecap="round" fill="none" />
          <MaiBlossom cx={23} cy={23} r={7.2} />
          <MaiBlossom cx={34} cy={16} r={5.4} fill="#FDE047" />
          <Circle cx={15} cy={31} r={2} fill="#FACC15" />
          <G x={99} y={100} rotation={14}>
            <Rect x={-9} y={-12} width={18} height={24} rx={3} fill="#DC2626" stroke="#FDE047" strokeWidth={1.1} />
            <Path d="M-9,-6 L0,1 L9,-6" fill="#B91C1C" stroke="#FDE047" strokeWidth={0.85} />
            <Circle cx={0} cy={2} r={3.6} fill="#FACC15" stroke="#991B1B" strokeWidth={0.5} />
          </G>
        </G>
      );

    case 'gio-to-hung-vuong':
      return (
        <G>
          <G x={24} y={24}>
            <Circle cx={0} cy={0} r={10.5} fill={`url(#${uid}-trim)`} stroke="#78350F" strokeWidth={0.9} />
            <Circle cx={0} cy={0} r={7.4} fill="none" stroke="#92400E" strokeWidth={0.7} strokeDasharray="2 1.8" />
            <Circle cx={0} cy={0} r={3.8} fill="#B45309" />
            <Circle cx={0} cy={0} r={1.8} fill="#FEF08A" />
          </G>
          <LotusFlower cx={101} cy={101} scale={0.95} />
          <SparkleStar cx={88} cy={109} r={3.5} fill="#FDE047" />
        </G>
      );

    case 'giai-phong-mien-nam':
      return (
        <G>
          <SparkleStar cx={25} cy={25} r={6} fill="#FDE047" />
          <Circle cx={34} cy={18} r={2.2} fill="#FACC15" />
          <VietnamFlagOrnament x={95} y={102} uid={uid} />
        </G>
      );

    case 'quoc-te-lao-dong':
      return (
        <G>
          <SparkleStar cx={25} cy={25} r={5.8} fill="#FEF08A" />
          <SparkleStar cx={34} cy={17} r={3.4} fill="#FDBA74" />
          <G x={100} y={100}>
            <Circle cx={0} cy={0} r={9.5} fill={`url(#${uid}-trim)`} stroke="#9A3412" strokeWidth={0.8} />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <Rect
                key={deg}
                x={-2}
                y={-12.5}
                width={4}
                height={4}
                rx={0.8}
                fill="#FDE047"
                stroke="#9A3412"
                strokeWidth={0.45}
                rotation={deg}
              />
            ))}
            <Circle cx={0} cy={0} r={4.2} fill="#EA580C" stroke="#FEF08A" strokeWidth={0.9} />
          </G>
        </G>
      );

    case 'thuong-binh-liet-si':
      return (
        <G>
          <G x={24} y={24}>
            <Circle cx={0} cy={0} r={9} fill="rgba(253, 224, 71, 0.25)" />
            <Path d="M0,-10 C4.5,-4 5.5,2 0,6.5 C-5.5,2 -4.5,-4 0,-10 Z" fill="#FACC15" stroke="#B45309" strokeWidth={0.7} />
            <Path d="M0,-5.5 C2.2,-2 2.4,1.5 0,4 C-2.4,1.5 -2.2,-2 0,-5.5 Z" fill="#FEF9C3" />
          </G>
          <LotusFlower cx={100} cy={101} scale={1.08} />
        </G>
      );

    case 'quoc-khanh':
      return (
        <G>
          <G x={24} y={24}>
            <Circle cx={0} cy={0} r={9.5} fill="#DC2626" stroke="#FDE047" strokeWidth={1.2} />
            <Polygon
              points="0,-5.5 1.5,-1.5 5.6,-1.5 2.3,1 3.5,5 0,2.5 -3.5,5 -2.3,1 -5.6,-1.5 -1.5,-1.5"
              fill="#FACC15"
            />
          </G>
          <VietnamFlagOrnament x={95} y={102} uid={uid} />
        </G>
      );

    case 'nha-giao-viet-nam':
      return (
        <G>
          <SparkleStar cx={25} cy={25} r={5.4} fill="#FDE047" />
          <G x={99} y={99} rotation={-14}>
            <Polygon points="-9,1 9,1 0,16" fill="#FDE68A" stroke="#B45309" strokeWidth={0.8} />
            <Circle cx={-5} cy={-3} r={4} fill="#F472B6" stroke="#BE185D" strokeWidth={0.5} />
            <Circle cx={5} cy={-3} r={4} fill="#FB7185" stroke="#BE185D" strokeWidth={0.5} />
            <Circle cx={0} cy={-7} r={4.2} fill="#FBBF24" stroke="#B45309" strokeWidth={0.5} />
            <Circle cx={0} cy={-1} r={3.6} fill="#A78BFA" stroke="#5B21B6" strokeWidth={0.5} />
            <Rect x={-9} y={7} width={18} height={6.5} rx={2} fill="#FEF3C7" stroke="#D97706" strokeWidth={0.6} />
            <SvgText x={0} y={11.8} textAnchor="middle" fontSize="5" fontWeight="800" fill="#92400E">
              20/11
            </SvgText>
          </G>
        </G>
      );

    case 'van-hoa-viet-nam':
      return (
        <G>
          <G x={24} y={24} rotation={-24}>
            <Polygon points="0,-13 -14,5 14,5" fill={`url(#${uid}-trim)`} stroke="#92400E" strokeWidth={0.85} />
            <Path d="M-9,0 L9,0 M-5,-5.5 L5,-5.5" stroke="#B45309" strokeWidth={0.6} opacity={0.65} />
            <Path d="M-5,5 Q0,11 5,5" fill="none" stroke="#DC2626" strokeWidth={1.2} />
          </G>
          <LotusFlower cx={100} cy={101} scale={1.04} />
        </G>
      );

    case 'quoc-te-phu-nu-8-3':
      return (
        <G>
          <SparkleStar cx={25} cy={25} r={5.4} fill="#FBCFE8" />
          <G x={100} y={100}>
            <Circle cx={0} cy={-6} r={4.4} fill="#F472B6" />
            <Circle cx={6} cy={0} r={4.4} fill="#EC4899" />
            <Circle cx={0} cy={6} r={4.4} fill="#F472B6" />
            <Circle cx={-6} cy={0} r={4.4} fill="#EC4899" />
            <Circle cx={0} cy={0} r={3.2} fill="#FDE047" />
          </G>
        </G>
      );

    case 'trung-thu':
      return (
        <G>
          <G x={24} y={24}>
            <Circle cx={0} cy={0} r={8.5} fill="#FDE047" />
            <Circle cx={3.6} cy={-2} r={7.2} fill="#312E81" />
          </G>
          <G x={100} y={100}>
            <Circle cx={0} cy={0} r={9} fill="#EA580C" stroke="#FDE047" strokeWidth={1.2} />
            <Polygon
              points="0,-5 1.4,-1.4 5.2,-1.4 2.1,0.9 3.2,4.5 0,2.3 -3.2,4.5 -2.1,0.9 -5.2,-1.4 -1.4,-1.4"
              fill="#FEF08A"
            />
          </G>
        </G>
      );

    case 'quoc-te-dan-ong-19-11':
      return (
        <G>
          <SparkleStar cx={25} cy={25} r={5.2} fill="#93C5FD" />
          <G x={100} y={101}>
            <Polygon points="-9,-5 0,0 -9,5" fill="#1E3A8A" stroke="#FDE68A" strokeWidth={0.9} />
            <Polygon points="9,-5 0,0 9,5" fill="#1E3A8A" stroke="#FDE68A" strokeWidth={0.9} />
            <Circle cx={0} cy={0} r={2.6} fill="#FDE68A" />
          </G>
        </G>
      );

    case 'giang-sinh-noel':
      return (
        <G>
          <G x={24} y={24}>
            <Circle cx={0} cy={0} r={7} fill="#DC2626" stroke="#FEF3C7" strokeWidth={1.2} />
            <SparkleStar cx={0} cy={0} r={4.5} fill="#FEF08A" />
          </G>
          <G x={100} y={100}>
            <Polygon points="0,-10 -8,5 8,5" fill="#16A34A" stroke="#FDE68A" strokeWidth={0.9} />
            <Circle cx={0} cy={-10} r={2.2} fill="#FACC15" />
            <Circle cx={-3} cy={1} r={1.6} fill="#EF4444" />
            <Circle cx={3} cy={2} r={1.6} fill="#FDE047" />
          </G>
        </G>
      );

    default:
      return null;
  }
}

export function HolidayAvatarFrame({
  size,
  frame,
  previewFrame,
  enabled = true,
}: HolidayAvatarFrameProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const [imgError, setImgError] = useState(false);

  const hookFrame = useHolidayAvatarFrame({
    previewFrame,
    enabled: frame === undefined && enabled,
  });
  const activeFrame = !enabled
    ? null
    : (frame !== undefined ? frame : hookFrame);

  useEffect(() => {
    setImgError(false);
  }, [activeFrame?.id]);

  if (!enabled || !activeFrame) return null;

  const frameSize = Math.round(size * (activeFrame.frameScale || 1.28));
  const offset = Math.round((size - frameSize) / 2);
  const { palette } = activeFrame;
  const useCustomPng = Boolean(activeFrame.hasCustomAsset && activeFrame.imageSource && !imgError);

  return (
    <View
      pointerEvents="none"
      style={[
        styles.overlay,
        {
          width: frameSize,
          height: frameSize,
          left: offset + Math.round((activeFrame.offsetX || 0) * size * 0.01),
          top: offset + Math.round((activeFrame.offsetY || 0) * size * 0.01),
        },
      ]}
    >
      {useCustomPng && activeFrame.imageSource ? (
        <Image
          source={activeFrame.imageSource}
          resizeMode="contain"
          onError={() => setImgError(true)}
          style={{ width: frameSize, height: frameSize }}
        />
      ) : (
        <Svg width={frameSize} height={frameSize} viewBox="0 0 128 128">
          <Defs>
            <LinearGradient id={`${uid}-ring`} x1="12%" y1="10%" x2="88%" y2="90%">
              <Stop offset="0%" stopColor={palette.ringStart} />
              <Stop offset="52%" stopColor={palette.ringMid} />
              <Stop offset="100%" stopColor={palette.ringEnd} />
            </LinearGradient>
            <LinearGradient id={`${uid}-trim`} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor={palette.trimLight} />
              <Stop offset="50%" stopColor={palette.trimDark} />
              <Stop offset="100%" stopColor={palette.trimLight} />
            </LinearGradient>
          </Defs>

          <Circle cx={64} cy={64} r={53.5} fill="none" stroke={palette.glow} strokeWidth={2.8} />
          <Circle cx={64} cy={64.8} r={50} fill="none" stroke="rgba(15, 23, 42, 0.28)" strokeWidth={8.2} />
          <Circle cx={64} cy={64} r={50} fill="none" stroke={`url(#${uid}-ring)`} strokeWidth={7.4} />
          <Path
            d="M 28.6 99.4 A 50 50 0 0 1 99.4 28.6"
            fill="none"
            stroke="rgba(255, 255, 255, 0.38)"
            strokeWidth={2.2}
            strokeLinecap="round"
          />
          <Circle cx={64} cy={64} r={53.7} fill="none" stroke={`url(#${uid}-trim)`} strokeWidth={1.7} />
          <Circle cx={64} cy={64} r={46.3} fill="none" stroke={`url(#${uid}-trim)`} strokeWidth={1.7} />

          <MobileHolidayOrnaments ornamentType={activeFrame.ornamentType} uid={uid} />
        </Svg>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    zIndex: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
