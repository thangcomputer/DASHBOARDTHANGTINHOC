import { useId } from 'react';

const TEAR_DROPS = [
  // 3 giọt nước mắt rơi lệch pha bên mắt trái
  { id: 'l1', cx: 46, cy: 84, rot: 22, scale: 1.0, delay: '0s' },
  { id: 'l2', cx: 36, cy: 90, rot: 30, scale: 0.85, delay: '0.38s' },
  { id: 'l3', cx: 52, cy: 92, rot: 14, scale: 0.78, delay: '0.76s' },
  // 3 giọt nước mắt rơi lệch pha bên mắt phải
  { id: 'r1', cx: 114, cy: 84, rot: -22, scale: 1.0, delay: '0.19s' },
  { id: 'r2', cx: 124, cy: 90, rot: -30, scale: 0.85, delay: '0.57s' },
  { id: 'r3', cx: 108, cy: 92, rot: -14, scale: 0.78, delay: '0.95s' },
];

/**
 * Mascot Hạt Nước GiaSuTinHoc24h thuần SVG + CSS Keyframes (60fps, KHÔNG GIF)
 * dành riêng cho màn Tổng kết tài khoản GiaSuTinHoc24h ([data-theme="giasutinhoc24h"]):
 * - passed === false: đội mũ cử nhân, mắt rưng rưng + 6 giọt nước mắt rơi lệch pha như mưa, thân cúi buồn nhẹ.
 * - passed === true: vẫy tay ăn mừng, nhún vui 60fps + nháy mắt tinh nghịch + hoa giấy bay nhẹ.
 */
export default function DewFinishMascotSvg({ passed = true, size = 124, className = '' }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const bodyGradId = `dewBody-${uid}`;
  const shineGradId = `dewShine-${uid}`;
  const capGradId = `dewCap-${uid}`;
  const tearGradId = `dewTear-${uid}`;
  const armGradId = `dewArm-${uid}`;
  const shadowGradId = `dewShadow-${uid}`;

  if (!passed) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 160 156"
        fill="none"
        role="img"
        aria-label="Hạt Nước GiaSuTinHoc24h buồn rớt nước mắt khi chưa đạt yêu cầu"
        className={`select-none overflow-visible ${className}`.trim()}
      >
        <defs>
          <radialGradient id={bodyGradId} cx="38%" cy="30%" r="68%">
            <stop offset="0%" stopColor="#D9F99D" />
            <stop offset="46%" stopColor="#65D62F" />
            <stop offset="86%" stopColor="#22A83B" />
            <stop offset="100%" stopColor="#15803D" />
          </radialGradient>
          <linearGradient id={shineGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={capGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#34D399" />
            <stop offset="55%" stopColor="#16A34A" />
            <stop offset="100%" stopColor="#14532D" />
          </linearGradient>
          <linearGradient id={tearGradId} x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor="#E0F2FE" />
            <stop offset="45%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#0284C7" />
          </linearGradient>
          <radialGradient id={shadowGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#0F172A" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Bóng mềm dưới chân */}
        <ellipse cx="80" cy="144" rx="34" ry="7" fill={`url(#${shadowGradId})`} />

        {/* Thân Hạt Nước cúi buồn rung nhẹ */}
        <g className="dew-sad-body">
          {/* Chân giọt nước */}
          <ellipse cx="66" cy="133" rx="9" ry="6.5" fill="#15803D" />
          <ellipse cx="94" cy="133" rx="9" ry="6.5" fill="#15803D" />
          <ellipse cx="64" cy="131.5" rx="4.5" ry="2.5" fill="#4ADE80" opacity="0.45" />
          <ellipse cx="92" cy="131.5" rx="4.5" ry="2.5" fill="#4ADE80" opacity="0.45" />

          {/* Tay xuôi buồn hai bên */}
          <path
            d="M44 97C36 104 35 113 40 117C44 120 49 115 51 108"
            fill="#22A83B"
            stroke="#15803D"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M116 97C124 104 125 113 120 117C116 120 111 115 109 108"
            fill="#22A83B"
            stroke="#15803D"
            strokeWidth="1.5"
            strokeLinecap="round"
          />

          {/* Thân giọt nước 3D */}
          <path
            d="M80 28C80 28 122 69 122 99C122 121.6 103.2 136 80 136C56.8 136 38 121.6 38 99C38 69 80 28 80 28Z"
            fill={`url(#${bodyGradId})`}
            stroke="#16A34A"
            strokeWidth="1.6"
          />

          {/* Mảng phản sáng kính bóng */}
          <ellipse
            cx="62"
            cy="72"
            rx="12"
            ry="22"
            transform="rotate(24 62 72)"
            fill={`url(#${shineGradId})`}
          />
          <circle cx="52" cy="94" r="3.2" fill="#FFFFFF" opacity="0.55" />

          {/* Mũ cử nhân xanh lá + tua vàng */}
          <g>
            <path d="M58 43C65 48 95 48 102 43L99 54C92 58 68 58 61 54Z" fill="#14532D" />
            <polygon
              points="80,18 117,33 80,47 43,33"
              fill={`url(#${capGradId})`}
              stroke="#14532D"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <circle cx="80" cy="32.5" r="3" fill="#FACC15" />
            <path d="M80 32.5C94 34 103 39 105 49" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" fill="none" />
            <ellipse cx="105.5" cy="52.5" rx="3.2" ry="5.5" fill="#FACC15" stroke="#D97706" strokeWidth="1" />
          </g>

          {/* Lông mày buồn xếch lên ở giữa */}
          <path d="M56 76C61 73 66 72 70 73.5" stroke="#14532D" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M104 76C99 73 94 72 90 73.5" stroke="#14532D" strokeWidth="2.6" strokeLinecap="round" />

          {/* Má hồng dịu */}
          <ellipse cx="52" cy="96" rx="6.5" ry="4" fill="#FB7185" opacity="0.34" />
          <ellipse cx="108" cy="96" rx="6.5" ry="4" fill="#FB7185" opacity="0.34" />

          {/* Đôi mắt long lanh ngấn nước */}
          <g>
            <ellipse cx="64" cy="86" rx="8.2" ry="9" fill="#0F172A" />
            <circle cx="61.5" cy="82.5" r="3" fill="#FFFFFF" />
            <circle cx="67.2" cy="87" r="1.4" fill="#FFFFFF" opacity="0.85" />
            <path d="M57.5 91C60.5 94 67.5 94 70.5 91" stroke="#7DD3FC" strokeWidth="2.2" strokeLinecap="round" fill="none" />

            <ellipse cx="96" cy="86" rx="8.2" ry="9" fill="#0F172A" />
            <circle cx="93.5" cy="82.5" r="3" fill="#FFFFFF" />
            <circle cx="99.2" cy="87" r="1.4" fill="#FFFFFF" opacity="0.85" />
            <path d="M89.5 91C92.5 94 99.5 94 102.5 91" stroke="#7DD3FC" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          </g>

          {/* Miệng mếu buồn */}
          <path
            d="M73 105C76.2 100.8 83.8 100.8 87 105"
            stroke="#14532D"
            strokeWidth="2.8"
            strokeLinecap="round"
            fill="none"
          />
        </g>

        {/* 6 giọt nước mắt pha lê rơi lệch pha như mưa */}
        {TEAR_DROPS.map((drop) => (
          <g key={drop.id} transform={`translate(${drop.cx}, ${drop.cy}) rotate(${drop.rot}) scale(${drop.scale})`}>
            <g className="dew-tear-drop" style={{ animationDelay: drop.delay }}>
              <path
                d="M0 -8C0 -8 5.2 -0.5 5.2 3.2C5.2 6.1 2.9 8.4 0 8.4C-2.9 8.4 -5.2 6.1 -5.2 3.2C-5.2 -0.5 0 -8 0 -8Z"
                fill={`url(#${tearGradId})`}
                stroke="#BAE6FD"
                strokeWidth="0.9"
              />
              <circle cx="-1.6" cy="1.8" r="1.35" fill="#FFFFFF" opacity="0.85" />
            </g>
          </g>
        ))}
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 160 156"
      fill="none"
      role="img"
      aria-label="Hạt Nước GiaSuTinHoc24h tươi cười nháy mắt ăn mừng khi vượt qua"
      className={`select-none overflow-visible ${className}`.trim()}
    >
      <defs>
        <radialGradient id={bodyGradId} cx="38%" cy="28%" r="70%">
          <stop offset="0%" stopColor="#ECFCCB" />
          <stop offset="44%" stopColor="#65E02A" />
          <stop offset="84%" stopColor="#22C55E" />
          <stop offset="100%" stopColor="#15803D" />
        </radialGradient>
        <linearGradient id={shineGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.88" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={armGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#84CC16" />
          <stop offset="100%" stopColor="#16A34A" />
        </linearGradient>
        <radialGradient id={shadowGradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#15803D" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#15803D" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Bóng mềm dưới chân */}
      <ellipse cx="80" cy="144" rx="34" ry="7" fill={`url(#${shadowGradId})`} />

      {/* Hoa giấy & tia lấp lánh nhẹ xung quanh */}
      <g opacity="0.92">
        <path d="M22 52L27 46L30 53Z" fill="#FACC15" />
        <rect x="128" y="46" width="8" height="4.5" rx="2" transform="rotate(-24 128 46)" fill="#4ADE80" />
        <rect x="133" y="76" width="7" height="4" rx="2" transform="rotate(28 133 76)" fill="#FB7185" />
        <rect x="20" y="78" width="7" height="4" rx="2" transform="rotate(-30 20 78)" fill="#38BDF8" />
        <circle cx="32" cy="36" r="2.8" fill="#86EFAC" />
        <circle cx="126" cy="34" r="3" fill="#FDE047" />
        <circle cx="138" cy="60" r="2.2" fill="#34D399" />
      </g>

      {/* Thân Hạt Nước nhún vui 60fps */}
      <g className="dew-happy-body">
        {/* Chân giọt nước */}
        <ellipse cx="66" cy="133" rx="9" ry="6.5" fill="#15803D" />
        <ellipse cx="94" cy="133" rx="9" ry="6.5" fill="#15803D" />
        <ellipse cx="64" cy="131.5" rx="4.5" ry="2.5" fill="#86EFAC" opacity="0.5" />
        <ellipse cx="92" cy="131.5" rx="4.5" ry="2.5" fill="#86EFAC" opacity="0.5" />

        {/* Hai tay giơ lên ăn mừng */}
        <path
          d="M44 96C32 90 25 81 28 74C31 69 38 72 44 80L49 88Z"
          fill={`url(#${armGradId})`}
          stroke="#15803D"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path
          d="M116 96C128 90 135 81 132 74C129 69 122 72 116 80L111 88Z"
          fill={`url(#${armGradId})`}
          stroke="#15803D"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />

        {/* Thân giọt nước 3D */}
        <path
          d="M80 22C80 22 123 66 123 98C123 121.4 103.8 136 80 136C56.2 136 37 121.4 37 98C37 66 80 22 80 22Z"
          fill={`url(#${bodyGradId})`}
          stroke="#16A34A"
          strokeWidth="1.6"
        />

        {/* Ánh bóng giọt nước trong veo */}
        <ellipse
          cx="62"
          cy="68"
          rx="12.5"
          ry="23"
          transform="rotate(24 62 68)"
          fill={`url(#${shineGradId})`}
        />
        <circle cx="51" cy="92" r="3.4" fill="#FFFFFF" opacity="0.62" />

        {/* Má hồng tươi tắn */}
        <ellipse cx="52" cy="97" rx="7.2" ry="4.4" fill="#FB7185" opacity="0.48" />
        <ellipse cx="108" cy="97" rx="7.2" ry="4.4" fill="#FB7185" opacity="0.48" />

        {/* Mắt trái mở tròn long lanh */}
        <g>
          <ellipse cx="64" cy="86" rx="8.2" ry="9" fill="#0F172A" />
          <circle cx="61.5" cy="82.5" r="3.2" fill="#FFFFFF" />
          <circle cx="67.2" cy="88" r="1.5" fill="#FFFFFF" opacity="0.9" />
        </g>

        {/* Mắt phải nháy tinh nghịch (60fps CSS keyframes dewWinkEye) */}
        <g className="dew-wink-eye">
          <ellipse cx="96" cy="86" rx="8.2" ry="8.8" fill="#0F172A" />
          <circle cx="93.5" cy="82.5" r="3.1" fill="#FFFFFF" />
          <circle cx="99.2" cy="88" r="1.4" fill="#FFFFFF" opacity="0.9" />
        </g>

        {/* Miệng cười tươi rạng rỡ */}
        <path
          d="M69 98C70.5 110.5 89.5 110.5 91 98C85 99.6 75 99.6 69 98Z"
          fill="#881337"
          stroke="#14532D"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <ellipse cx="80" cy="105.5" rx="6.2" ry="3.2" fill="#FB7185" />
      </g>
    </svg>
  );
}

/** Alias tiện dụng cho mascot Hạt Nước chuyển động 60fps thuần SVG theo mood ('passed' | 'failed'). */
export function DewAnimatedMascot({ mood = 'passed', size = 76, className = '' }) {
  return <DewFinishMascotSvg passed={mood !== 'failed' && mood !== 'sad'} size={size} className={className} />;
}
