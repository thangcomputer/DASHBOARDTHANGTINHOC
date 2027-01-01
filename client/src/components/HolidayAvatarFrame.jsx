import React, { useEffect, useId, useState } from 'react';
import { useHolidayAvatarFrame } from '../utils/holidayAvatarFrames';

function MaiBlossom({ cx, cy, r = 6, fill = '#FACC15', center = '#B91C1C' }) {
  const petals = [0, 72, 144, 216, 288];
  return (
    <g transform={`translate(${cx}, ${cy})`}>
      {petals.map((deg) => (
        <ellipse
          key={deg}
          cx={0}
          cy={-r * 0.62}
          rx={r * 0.42}
          ry={r * 0.56}
          fill={fill}
          stroke="#B45309"
          strokeWidth="0.45"
          transform={`rotate(${deg})`}
        />
      ))}
      <circle cx={0} cy={0} r={r * 0.28} fill={center} />
    </g>
  );
}

function LotusFlower({ cx, cy, scale = 1 }) {
  return (
    <g transform={`translate(${cx}, ${cy}) scale(${scale})`}>
      <ellipse cx={-7} cy={4} rx={5.5} ry={2.4} fill="#15803D" transform="rotate(-18 -7 4)" />
      <ellipse cx={7} cy={4} rx={5.5} ry={2.4} fill="#15803D" transform="rotate(18 7 4)" />
      <ellipse cx={-5.5} cy={-1} rx={4.2} ry={6.5} fill="#F472B6" stroke="#BE185D" strokeWidth="0.6" transform="rotate(-34 -5.5 -1)" />
      <ellipse cx={5.5} cy={-1} rx={4.2} ry={6.5} fill="#F472B6" stroke="#BE185D" strokeWidth="0.6" transform="rotate(34 5.5 -1)" />
      <ellipse cx={-2.8} cy={-2.4} rx={4} ry={7.2} fill="#F9A8D4" stroke="#DB2777" strokeWidth="0.6" transform="rotate(-16 -2.8 -2.4)" />
      <ellipse cx={2.8} cy={-2.4} rx={4} ry={7.2} fill="#F9A8D4" stroke="#DB2777" strokeWidth="0.6" transform="rotate(16 2.8 -2.4)" />
      <ellipse cx={0} cy={-3.5} rx={4.2} ry={8.2} fill="#FCE7F3" stroke="#DB2777" strokeWidth="0.65" />
      <circle cx={0} cy={-1} r={2.2} fill="#FACC15" />
    </g>
  );
}

function VietnamFlagOrnament({ x, y, uid }) {
  return (
    <g transform={`translate(${x}, ${y}) rotate(6)`}>
      {/* Golden flagpole */}
      <rect x={-1.5} y={-14} width={2.8} height={31} rx={1.4} fill={`url(#${uid}-trim)`} stroke="#78350F" strokeWidth="0.5" />
      <circle cx={0} cy={-15} r={2.4} fill="#FDE047" stroke="#92400E" strokeWidth="0.55" />
      {/* Waving red flag */}
      <path
        d="M1.2,-12.5 C7,-14.5 14,-10.5 21,-12.5 L21,1.8 C14,3.8 7,-0.2 1.2,1.8 Z"
        fill="#DC2626"
        stroke="#991B1B"
        strokeWidth="0.7"
      />
      {/* Yellow 5-pointed star */}
      <polygon
        points="11,-8.5 12.2,-5.2 15.6,-5.2 12.8,-3.1 13.9,0.2 11,-1.8 8.1,0.2 9.2,-3.1 6.4,-5.2 9.8,-5.2"
        fill="#FACC15"
      />
    </g>
  );
}

function SparkleStar({ cx, cy, r = 4.5, fill = '#FDE047' }) {
  return (
    <path
      d={`M ${cx} ${cy - r} Q ${cx} ${cy} ${cx + r} ${cy} Q ${cx} ${cy} ${cx} ${cy + r} Q ${cx} ${cy} ${cx - r} ${cy} Q ${cx} ${cy} ${cx} ${cy - r} Z`}
      fill={fill}
      stroke="#B45309"
      strokeWidth="0.4"
    />
  );
}

function HolidayOrnaments({ ornamentType, uid }) {
  switch (ornamentType) {
    case 'tet-duong-lich':
      return (
        <g>
          {/* Tilted golden party hat top-left */}
          <g transform="translate(26, 24) rotate(-28)">
            <polygon points="0,-16 -10,8 10,8" fill={`url(#${uid}-trim)`} stroke="#92400E" strokeWidth="0.8" />
            <path d="M-5.5,-3 L6,-1 M-7.8,3 L8.2,4.5" stroke="#0284C7" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx={0} cy={-16.5} r={3} fill="#FFFFFF" stroke="#D97706" strokeWidth="0.6" />
          </g>
          {/* Sparkle bursts bottom-right */}
          <SparkleStar cx={99} cy={99} r={6.5} fill="#FEF08A" />
          <SparkleStar cx={108} cy={88} r={4} fill="#7DD3FC" />
          <SparkleStar cx={87} cy={109} r={3.8} fill="#FDE047" />
        </g>
      );

    case 'tet-nguyen-dan':
      return (
        <g>
          {/* Peach/Mai blossom branch top-left */}
          <path d="M12,35 Q24,22 39,14" stroke="#78350F" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          <MaiBlossom cx={23} cy={23} r={7.2} />
          <MaiBlossom cx={34} cy={16} r={5.4} fill="#FDE047" />
          <circle cx={15} cy={31} r={2} fill="#FACC15" />
          {/* Red-gold Lì Xì envelope bottom-right */}
          <g transform="translate(99, 100) rotate(14)">
            <rect x={-9} y={-12} width={18} height={24} rx={3} fill="#DC2626" stroke="#FDE047" strokeWidth="1.1" />
            <path d="M-9,-6 L0,1 L9,-6" fill="#B91C1C" stroke="#FDE047" strokeWidth="0.85" />
            <circle cx={0} cy={2} r={3.6} fill="#FACC15" stroke="#991B1B" strokeWidth="0.5" />
          </g>
        </g>
      );

    case 'gio-to-hung-vuong':
      return (
        <g>
          {/* Dong Son golden bronze drum medallion top-left */}
          <g transform="translate(24, 24)">
            <circle cx={0} cy={0} r={10.5} fill={`url(#${uid}-trim)`} stroke="#78350F" strokeWidth="0.9" />
            <circle cx={0} cy={0} r={7.4} fill="none" stroke="#92400E" strokeWidth="0.7" strokeDasharray="2 1.8" />
            <circle cx={0} cy={0} r={3.8} fill="#B45309" />
            <circle cx={0} cy={0} r={1.8} fill="#FEF08A" />
          </g>
          {/* Traditional crimson-gold badge & lotus bottom-right */}
          <LotusFlower cx={101} cy={101} scale={0.95} />
          <SparkleStar cx={88} cy={109} r={3.5} fill="#FDE047" />
        </g>
      );

    case 'giai-phong-mien-nam':
      return (
        <g>
          <SparkleStar cx={25} cy={25} r={6} fill="#FDE047" />
          <circle cx={34} cy={18} r={2.2} fill="#FACC15" />
          <VietnamFlagOrnament x={95} y={102} uid={uid} />
        </g>
      );

    case 'quoc-te-lao-dong':
      return (
        <g>
          <SparkleStar cx={25} cy={25} r={5.8} fill="#FEF08A" />
          <SparkleStar cx={34} cy={17} r={3.4} fill="#FDBA74" />
          {/* Golden gear + celebratory wreath bottom-right */}
          <g transform="translate(100, 100)">
            <circle cx={0} cy={0} r={9.5} fill={`url(#${uid}-trim)`} stroke="#9A3412" strokeWidth="0.8" />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <rect
                key={deg}
                x={-2}
                y={-12.5}
                width={4}
                height={4}
                rx={0.8}
                fill="#FDE047"
                stroke="#9A3412"
                strokeWidth="0.45"
                transform={`rotate(${deg})`}
              />
            ))}
            <circle cx={0} cy={0} r={4.2} fill="#EA580C" stroke="#FEF08A" strokeWidth="0.9" />
          </g>
        </g>
      );

    case 'thuong-binh-liet-si':
      return (
        <g>
          {/* Warm memorial flame glow top-left */}
          <g transform="translate(24, 24)">
            <circle cx={0} cy={0} r={9} fill="rgba(253, 224, 71, 0.25)" />
            <path d="M0,-10 C4.5,-4 5.5,2 0,6.5 C-5.5,2 -4.5,-4 0,-10 Z" fill="#FACC15" stroke="#B45309" strokeWidth="0.7" />
            <path d="M0,-5.5 C2.2,-2 2.4,1.5 0,4 C-2.4,1.5 -2.2,-2 0,-5.5 Z" fill="#FEF9C3" />
          </g>
          {/* Memorial lotus bottom-right */}
          <LotusFlower cx={100} cy={101} scale={1.08} />
        </g>
      );

    case 'quoc-khanh':
      return (
        <g>
          {/* Red-gold star crest top-left */}
          <g transform="translate(24, 24)">
            <circle cx={0} cy={0} r={9.5} fill="#DC2626" stroke="#FDE047" strokeWidth="1.2" />
            <polygon
              points="0,-5.5 1.5,-1.5 5.6,-1.5 2.3,1 3.5,5 0,2.5 -3.5,5 -2.3,1 -5.6,-1.5 -1.5,-1.5"
              fill="#FACC15"
            />
          </g>
          <VietnamFlagOrnament x={95} y={102} uid={uid} />
        </g>
      );

    case 'nha-giao-viet-nam':
      return (
        <g>
          <SparkleStar cx={25} cy={25} r={5.4} fill="#FDE047" />
          {/* Wrapped flower bouquet + 20/11 ribbon bottom-right */}
          <g transform="translate(99, 99) rotate(-14)">
            <polygon points="-9,1 9,1 0,16" fill="#FDE68A" stroke="#B45309" strokeWidth="0.8" />
            <circle cx={-5} cy={-3} r={4} fill="#F472B6" stroke="#BE185D" strokeWidth="0.5" />
            <circle cx={5} cy={-3} r={4} fill="#FB7185" stroke="#BE185D" strokeWidth="0.5" />
            <circle cx={0} cy={-7} r={4.2} fill="#FBBF24" stroke="#B45309" strokeWidth="0.5" />
            <circle cx={0} cy={-1} r={3.6} fill="#A78BFA" stroke="#5B21B6" strokeWidth="0.5" />
            <rect x={-9} y={7} width={18} height={6.5} rx={2} fill="#FEF3C7" stroke="#D97706" strokeWidth="0.6" />
            <text x={0} y={11.8} textAnchor="middle" fontSize="5" fontWeight="800" fill="#92400E">
              20/11
            </text>
          </g>
        </g>
      );

    case 'van-hoa-viet-nam':
      return (
        <g>
          {/* Traditional Non La conical hat top-left */}
          <g transform="translate(24, 24) rotate(-24)">
            <polygon points="0,-13 -14,5 14,5" fill={`url(#${uid}-trim)`} stroke="#92400E" strokeWidth="0.85" />
            <path d="M-9,0 L9,0 M-5,-5.5 L5,-5.5" stroke="#B45309" strokeWidth="0.6" opacity="0.65" />
            <path d="M-5,5 Q0,11 5,5" fill="none" stroke="#DC2626" strokeWidth="1.2" />
          </g>
          {/* Cultural pink lotus bottom-right */}
          <LotusFlower cx={100} cy={101} scale={1.04} />
        </g>
      );

    case 'quoc-te-phu-nu-8-3':
      return (
        <g>
          <SparkleStar cx={25} cy={25} r={5.4} fill="#FBCFE8" />
          <g transform="translate(100, 100)">
            <circle cx={0} cy={-6} r={4.4} fill="#F472B6" />
            <circle cx={6} cy={0} r={4.4} fill="#EC4899" />
            <circle cx={0} cy={6} r={4.4} fill="#F472B6" />
            <circle cx={-6} cy={0} r={4.4} fill="#EC4899" />
            <circle cx={0} cy={0} r={3.2} fill="#FDE047" />
          </g>
        </g>
      );

    case 'trung-thu':
      return (
        <g>
          <g transform="translate(24, 24)">
            <circle cx={0} cy={0} r={8.5} fill="#FDE047" />
            <circle cx={3.6} cy={-2} r={7.2} fill="#312E81" />
          </g>
          <g transform="translate(100, 100)">
            <circle cx={0} cy={0} r={9} fill="#EA580C" stroke="#FDE047" strokeWidth="1.2" />
            <polygon
              points="0,-5 1.4,-1.4 5.2,-1.4 2.1,0.9 3.2,4.5 0,2.3 -3.2,4.5 -2.1,0.9 -5.2,-1.4 -1.4,-1.4"
              fill="#FEF08A"
            />
          </g>
        </g>
      );

    case 'quoc-te-dan-ong-19-11':
      return (
        <g>
          <SparkleStar cx={25} cy={25} r={5.2} fill="#93C5FD" />
          <g transform="translate(100, 101)">
            <polygon points="-9,-5 0,0 -9,5" fill="#1E3A8A" stroke="#FDE68A" strokeWidth="0.9" />
            <polygon points="9,-5 0,0 9,5" fill="#1E3A8A" stroke="#FDE68A" strokeWidth="0.9" />
            <circle cx={0} cy={0} r={2.6} fill="#FDE68A" />
          </g>
        </g>
      );

    case 'giang-sinh-noel':
      return (
        <g>
          <g transform="translate(24, 24)">
            <circle cx={0} cy={0} r={7} fill="#DC2626" stroke="#FEF3C7" strokeWidth="1.2" />
            <SparkleStar cx={0} cy={0} r={4.5} fill="#FEF08A" />
          </g>
          <g transform="translate(100, 100)">
            <polygon points="0,-10 -8,5 8,5" fill="#16A34A" stroke="#FDE68A" strokeWidth="0.9" />
            <circle cx={0} cy={-10} r={2.2} fill="#FACC15" />
            <circle cx={-3} cy={1} r={1.6} fill="#EF4444" />
            <circle cx={3} cy={2} r={1.6} fill="#FDE047" />
          </g>
        </g>
      );

    default:
      return null;
  }
}

export default function HolidayAvatarFrame({
  frame,
  previewFrame,
  enabled = true,
  role,
  isGiaSuTinHoc24h,
  className = '',
}) {
  const hookFrame = useHolidayAvatarFrame({
    previewFrame,
    enabled: frame === undefined && enabled,
    role,
    isGiaSuTinHoc24h,
  });
  const activeFrame = frame !== undefined ? frame : hookFrame;
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [activeFrame?.id, activeFrame?.imagePath]);

  if (!enabled || !activeFrame) return null;

  const scalePct = Math.round((activeFrame.frameScale || 1.28) * 100);
  const offsetPct = (100 - scalePct) / 2;
  const leftPct = offsetPct + (activeFrame.offsetX || 0);
  const topPct = offsetPct + (activeFrame.offsetY || 0);
  const { palette } = activeFrame;

  const useCustomPng = Boolean(activeFrame.hasCustomAsset && activeFrame.imagePath && !imgError);

  return (
    <span
      aria-hidden="true"
      data-holiday-avatar-frame={activeFrame.id}
      className={`pointer-events-none absolute z-10 select-none ${className}`}
      style={{
        width: `${scalePct}%`,
        height: `${scalePct}%`,
        left: `${leftPct}%`,
        top: `${topPct}%`,
      }}
    >
      {useCustomPng ? (
        <img
          src={activeFrame.imagePath}
          alt=""
          draggable={false}
          onError={() => setImgError(true)}
          className="h-full w-full object-contain drop-shadow-[0_2px_4px_rgba(15,23,42,0.22)]"
        />
      ) : (
        <svg
          viewBox="0 0 128 128"
          overflow="visible"
          className="h-full w-full drop-shadow-[0_2px_5px_rgba(15,23,42,0.22)]"
        >
          <defs>
            <linearGradient id={`${uid}-ring`} x1="12%" y1="10%" x2="88%" y2="90%">
              <stop offset="0%" stopColor={palette.ringStart} />
              <stop offset="52%" stopColor={palette.ringMid} />
              <stop offset="100%" stopColor={palette.ringEnd} />
            </linearGradient>
            <linearGradient id={`${uid}-trim`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={palette.trimLight} />
              <stop offset="50%" stopColor={palette.trimDark} />
              <stop offset="100%" stopColor={palette.trimLight} />
            </linearGradient>
          </defs>

          {/* Soft outer halo */}
          <circle cx="64" cy="64" r="53.5" fill="none" stroke={palette.glow} strokeWidth="2.8" />

          {/* Dark depth shadow behind ring */}
          <circle cx="64" cy="64.8" r="50" fill="none" stroke="rgba(15, 23, 42, 0.28)" strokeWidth="8.2" />

          {/* Main 3D beveled colored ring */}
          <circle cx="64" cy="64" r="50" fill="none" stroke={`url(#${uid}-ring)`} strokeWidth="7.4" />

          {/* Subtle upper-left specular highlight */}
          <path
            d="M 28.6 99.4 A 50 50 0 0 1 99.4 28.6"
            fill="none"
            stroke="rgba(255, 255, 255, 0.38)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />

          {/* Outer & inner metallic double-bezel trims */}
          <circle cx="64" cy="64" r="53.7" fill="none" stroke={`url(#${uid}-trim)`} strokeWidth="1.7" />
          <circle cx="64" cy="64" r="46.3" fill="none" stroke={`url(#${uid}-trim)`} strokeWidth="1.7" />

          {/* Corner holiday ornaments */}
          <HolidayOrnaments ornamentType={activeFrame.ornamentType} uid={uid} />
        </svg>
      )}
    </span>
  );
}
