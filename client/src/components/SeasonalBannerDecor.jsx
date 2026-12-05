import React from 'react';

const SNOWFLAKES = [
  { left: '12%', delay: '0s', duration: '7.5s', size: 6 },
  { left: '28%', delay: '1.8s', duration: '9s', size: 4 },
  { left: '46%', delay: '0.9s', duration: '6.8s', size: 7 },
  { left: '63%', delay: '2.6s', duration: '8.2s', size: 5 },
  { left: '78%', delay: '0.4s', duration: '7.2s', size: 6 },
  { left: '89%', delay: '3.1s', duration: '8.8s', size: 5 },
  { left: '36%', delay: '3.9s', duration: '7.9s', size: 4 },
];

/**
 * Họa tiết trang trí góc phải theo chủ đề ngày thường & ngày lễ (Web App).
 * Toàn bộ dùng pointer-events-none để không cản thao tác click.
 */
export default function SeasonalBannerDecor({ patternType = 'normal', compact = false }) {
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
      aria-hidden="true"
    >
      {patternType === 'normal' ? (
        <>
          <span
            className={`absolute rounded-full border-[14px] border-[#10B981]/10 ${compact
              ? '-right-6 -bottom-6 h-28 w-28 border-white/15'
              : 'right-4 top-1/2 -translate-y-1/2 h-44 w-44 md:h-48 md:w-48'
              }`}
          />
          <span
            className={`absolute rounded-full border ${compact
              ? 'right-3 bottom-3 h-16 w-16 border-white/20'
              : 'right-11 top-1/2 -translate-y-1/2 h-28 w-28 md:h-32 md:w-32 border-[#10B981]/18 bg-[#DCFCE7]/35'
              }`}
          />
        </>
      ) : null}

      {patternType === 'tet' ? (
        <svg viewBox="0 0 600 220" className="h-full w-full" preserveAspectRatio="xMaxYMid slice">
          <defs>
            <radialGradient id="tetGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FDE047" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#FDE047" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="505" cy="110" r="88" fill="url(#tetGlow)" />
          <circle cx="505" cy="110" r="68" fill="none" stroke="#FDE68A" strokeOpacity="0.32" strokeWidth="2.5" strokeDasharray="6 4" />
          {/* Cành mai vàng góc phải trên */}
          <path d="M350,0 Q405,42 465,36 T555,68" fill="none" stroke="#78350F" strokeOpacity="0.45" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M408,28 Q430,8 446,16" fill="none" stroke="#78350F" strokeOpacity="0.4" strokeWidth="2" strokeLinecap="round" />
          {[
            [390, 26, 9],
            [426, 40, 11],
            [448, 16, 8],
            [474, 42, 10],
            [510, 56, 8],
            [372, 12, 7],
          ].map(([cx, cy, r], idx) => (
            <g key={idx} transform={`translate(${cx} ${cy})`}>
              <circle cx="0" cy={-r * 0.55} r={r * 0.48} fill="#FDE047" fillOpacity="0.82" />
              <circle cx={r * 0.52} cy={-r * 0.16} r={r * 0.48} fill="#FACC15" fillOpacity="0.82" />
              <circle cx={r * 0.32} cy={r * 0.46} r={r * 0.48} fill="#FDE047" fillOpacity="0.82" />
              <circle cx={-r * 0.32} cy={r * 0.46} r={r * 0.48} fill="#FACC15" fillOpacity="0.82" />
              <circle cx={-r * 0.52} cy={-r * 0.16} r={r * 0.48} fill="#FDE047" fillOpacity="0.82" />
              <circle cx="0" cy="0" r={r * 0.28} fill="#B45309" fillOpacity="0.7" />
            </g>
          ))}
          {/* Đèn lồng đỏ góc phải */}
          {[
            [562, 56, 15],
            [438, 72, 11],
          ].map(([cx, cy, r], idx) => (
            <g key={idx}>
              <line x1={cx} y1="0" x2={cx} y2={cy - r} stroke="#FDE68A" strokeOpacity="0.55" strokeWidth="1.4" />
              <ellipse cx={cx} cy={cy} rx={r} ry={r * 1.15} fill="#991B1B" fillOpacity="0.6" stroke="#FDE047" strokeOpacity="0.6" strokeWidth="1.4" />
              <rect x={cx - r * 0.45} y={cy - r * 1.25} width={r * 0.9} height="4" rx="1.5" fill="#FACC15" fillOpacity="0.78" />
              <rect x={cx - r * 0.45} y={cy + r * 1.05} width={r * 0.9} height="4" rx="1.5" fill="#FACC15" fillOpacity="0.78" />
              <line x1={cx} y1={cy + r * 1.2} x2={cx} y2={cy + r * 1.9} stroke="#FDE047" strokeOpacity="0.7" strokeWidth="1.5" />
            </g>
          ))}
          {/* Khung góc trang trí mảnh */}
          <path d="M12,32 L12,12 L32,12" fill="none" stroke="#FDE68A" strokeOpacity="0.32" strokeWidth="2" />
          <path d="M588,188 L588,208 L568,208" fill="none" stroke="#FDE68A" strokeOpacity="0.32" strokeWidth="2" />
        </svg>
      ) : null}

      {patternType === 'snow' ? (
        <>
          <svg viewBox="0 0 600 220" className="h-full w-full" preserveAspectRatio="xMaxYMid slice">
            <path d="M0,196 Q160,162 320,188 T600,178 L600,220 L0,220 Z" fill="#FFFFFF" fillOpacity="0.1" />
            {[
              [420, 40, 14],
              [556, 48, 16],
              [470, 174, 12],
              [360, 74, 10],
            ].map(([cx, cy, r], idx) => (
              <g key={idx} transform={`translate(${cx} ${cy})`} stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="1.6" strokeLinecap="round">
                <line x1={-r} y1="0" x2={r} y2="0" />
                <line x1="0" y1={-r} x2="0" y2={r} />
                <line x1={-r * 0.7} y1={-r * 0.7} x2={r * 0.7} y2={r * 0.7} />
                <line x1={-r * 0.7} y1={r * 0.7} x2={r * 0.7} y2={-r * 0.7} />
              </g>
            ))}
          </svg>
          {SNOWFLAKES.map((flake, idx) => (
            <span
              key={idx}
              className="seasonal-snow-flake"
              style={{
                left: flake.left,
                width: `${flake.size}px`,
                height: `${flake.size}px`,
                animationDelay: flake.delay,
                animationDuration: flake.duration,
              }}
            />
          ))}
        </>
      ) : null}

      {patternType === 'fireworks' ? (
        <svg viewBox="0 0 600 220" className="h-full w-full" preserveAspectRatio="xMaxYMid slice">
          {[
            [435, 58, 28, '#FDE047'],
            [545, 48, 22, '#BAE6FD'],
            [495, 162, 18, '#FDE68A'],
          ].map(([cx, cy, r, color], idx) => (
            <g key={idx} transform={`translate(${cx} ${cy})`} opacity="0.35">
              {Array.from({ length: 10 }).map((_, rayIdx) => {
                const angle = (rayIdx * Math.PI * 2) / 10;
                const x1 = Math.cos(angle) * (r * 0.35);
                const y1 = Math.sin(angle) * (r * 0.35);
                const x2 = Math.cos(angle) * r;
                const y2 = Math.sin(angle) * r;
                return (
                  <g key={rayIdx}>
                    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth="2" strokeLinecap="round" />
                    <circle cx={x2 * 1.15} cy={y2 * 1.15} r="2.2" fill={color} />
                  </g>
                );
              })}
            </g>
          ))}
        </svg>
      ) : null}

      {patternType === 'blossom' ? (
        <svg viewBox="0 0 600 220" className="h-full w-full" preserveAspectRatio="xMaxYMid slice">
          <circle cx="508" cy="112" r="76" fill="#F472B6" fillOpacity="0.14" />
          {[
            [405, 42, 12],
            [465, 28, 10],
            [558, 52, 13],
            [438, 178, 11],
            [562, 174, 9],
          ].map(([cx, cy, r], idx) => (
            <g key={idx} transform={`translate(${cx} ${cy})`} opacity="0.45">
              <circle cx="0" cy={-r * 0.55} r={r * 0.45} fill="#F472B6" />
              <circle cx={r * 0.52} cy={-r * 0.16} r={r * 0.45} fill="#EC4899" />
              <circle cx={r * 0.32} cy={r * 0.45} r={r * 0.45} fill="#F472B6" />
              <circle cx={-r * 0.32} cy={r * 0.45} r={r * 0.45} fill="#EC4899" />
              <circle cx={-r * 0.52} cy={-r * 0.16} r={r * 0.45} fill="#F472B6" />
              <circle cx="0" cy="0" r={r * 0.25} fill="#FDE047" />
            </g>
          ))}
        </svg>
      ) : null}

      {patternType === 'star' ? (
        <svg viewBox="0 0 600 220" className="h-full w-full" preserveAspectRatio="xMaxYMid slice">
          <circle cx="515" cy="110" r="82" fill="#FACC15" fillOpacity="0.16" />
          <polygon
            points="430,30 437,51 459,51 441,64 448,85 430,72 412,85 419,64 401,51 423,51"
            fill="#FACC15"
            fillOpacity="0.28"
          />
          <polygon
            points="560,26 564,38 577,38 567,45 571,57 560,50 549,57 553,45 543,38 556,38"
            fill="#FACC15"
            fillOpacity="0.32"
          />
        </svg>
      ) : null}

      {patternType === 'lantern' ? (
        <svg viewBox="0 0 600 220" className="h-full w-full" preserveAspectRatio="xMaxYMid slice">
          <circle cx="545" cy="52" r="32" fill="#FDE047" fillOpacity="0.3" />
          <circle cx="556" cy="46" r="26" fill="#312E81" fillOpacity="0.35" />
          <circle cx="430" cy="46" r="2.2" fill="#FDE68A" fillOpacity="0.65" />
          <circle cx="468" cy="24" r="1.8" fill="#FFFFFF" fillOpacity="0.55" />
          <circle cx="385" cy="68" r="1.8" fill="#FDE68A" fillOpacity="0.55" />
          <g transform="translate(425 78)" opacity="0.5">
            <line x1="0" y1="-78" x2="0" y2="-14" stroke="#FDE68A" strokeWidth="1.5" />
            <ellipse cx="0" cy="0" rx="14" ry="17" fill="#EA580C" stroke="#FDE047" strokeWidth="1.5" />
            <line x1="0" y1="17" x2="0" y2="27" stroke="#FDE047" strokeWidth="1.5" />
          </g>
        </svg>
      ) : null}

      {patternType === 'gentleman' ? (
        <svg viewBox="0 0 600 220" className="h-full w-full" preserveAspectRatio="xMaxYMid slice">
          <circle cx="515" cy="110" r="82" fill="#60A5FA" fillOpacity="0.14" />
          <circle cx="515" cy="110" r="56" fill="none" stroke="#93C5FD" strokeOpacity="0.22" strokeWidth="2" />
          <polygon points="390,34 405,46 390,58 375,46" fill="#93C5FD" fillOpacity="0.22" />
          <polygon points="566,170 578,180 566,190 554,180" fill="#93C5FD" fillOpacity="0.22" />
        </svg>
      ) : null}

      {patternType === 'teacher' ? (
        <svg viewBox="0 0 600 220" className="h-full w-full" preserveAspectRatio="xMaxYMid slice">
          <circle cx="510" cy="110" r="82" fill="#FDE68A" fillOpacity="0.18" />
          {[
            [412, 42, 11],
            [564, 52, 12],
            [442, 180, 9],
          ].map(([cx, cy, r], idx) => (
            <g key={idx} transform={`translate(${cx} ${cy})`} opacity="0.42">
              <circle cx="0" cy={-r * 0.5} r={r * 0.45} fill="#FEF3C7" />
              <circle cx={r * 0.5} cy="0" r={r * 0.45} fill="#FDE68A" />
              <circle cx="0" cy={r * 0.5} r={r * 0.45} fill="#FEF3C7" />
              <circle cx={-r * 0.5} cy="0" r={r * 0.45} fill="#FDE68A" />
              <circle cx="0" cy="0" r={r * 0.25} fill="#F59E0B" />
            </g>
          ))}
        </svg>
      ) : null}

      {patternType === 'culture' ? (
        <svg viewBox="0 0 600 220" className="h-full w-full" preserveAspectRatio="xMaxYMid slice">
          <circle cx="510" cy="110" r="80" fill="#BAE6FD" fillOpacity="0.18" />
          <path d="M370,192 Q440,164 510,188 T600,176" fill="none" stroke="#E0F2FE" strokeOpacity="0.28" strokeWidth="2.5" />
          <circle cx="420" cy="48" r="18" fill="none" stroke="#BAE6FD" strokeOpacity="0.28" strokeWidth="2" />
          <circle cx="562" cy="56" r="12" fill="none" stroke="#BAE6FD" strokeOpacity="0.28" strokeWidth="2" />
        </svg>
      ) : null}
    </div>
  );
}
