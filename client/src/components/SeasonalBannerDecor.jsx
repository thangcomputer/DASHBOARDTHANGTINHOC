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
export default function SeasonalBannerDecor({
  patternType = 'normal',
  compact = false,
  ringColor = 'rgba(220, 38, 38, 0.14)',
  ringFill = 'rgba(254, 226, 226, 0.42)',
}) {
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
      aria-hidden="true"
    >
      {/* Vòng tròn đồng tâm mềm mại bên phải sau hình minh họa 3D */}
      <span
        style={{ borderColor: ringColor }}
        className={`absolute rounded-full ${compact
          ? '-right-6 -bottom-6 h-28 w-28 border-[10px]'
          : 'right-3 top-1/2 -translate-y-1/2 h-44 w-44 md:h-52 md:w-52 border-[14px]'
          }`}
      />
      <span
        style={{ borderColor: ringColor, backgroundColor: ringFill }}
        className={`cms-season-disc absolute rounded-full border ${compact
          ? 'right-2 bottom-2 h-16 w-16'
          : 'right-11 top-1/2 -translate-y-1/2 h-28 w-28 md:h-36 md:w-36'
          }`}
      />

      {patternType === 'tet' ? (
        <svg viewBox="0 0 600 220" className="h-full w-full" preserveAspectRatio="xMaxYMid slice">
          <defs>
            <radialGradient id="tetGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FDE047" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#FDE047" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="505" cy="110" r="88" fill="url(#tetGlow)" />
          <circle cx="505" cy="110" r="68" fill="none" stroke="#F59E0B" strokeOpacity="0.22" strokeWidth="2" strokeDasharray="6 4" />
          {/* Cánh mai rơi nhẹ nhàng */}
          {[
            [390, 26, 9],
            [426, 40, 10],
            [448, 16, 8],
            [372, 148, 7],
            [412, 182, 8],
          ].map(([cx, cy, r], idx) => (
            <g key={idx} transform={`translate(${cx} ${cy})`} opacity="0.5">
              <circle cx="0" cy={-r * 0.55} r={r * 0.45} fill="#FBBF24" />
              <circle cx={r * 0.52} cy={-r * 0.16} r={r * 0.45} fill="#F59E0B" />
              <circle cx={r * 0.32} cy={r * 0.46} r={r * 0.45} fill="#FBBF24" />
              <circle cx={-r * 0.32} cy={r * 0.46} r={r * 0.45} fill="#F59E0B" />
              <circle cx={-r * 0.52} cy={-r * 0.16} r={r * 0.45} fill="#FBBF24" />
              <circle cx="0" cy="0" r={r * 0.24} fill="#B45309" />
            </g>
          ))}
        </svg>
      ) : null}

      {patternType === 'snow' ? (
        <>
          <svg viewBox="0 0 600 220" className="h-full w-full" preserveAspectRatio="xMaxYMid slice">
            <path d="M0,196 Q160,162 320,188 T600,178 L600,220 L0,220 Z" fill="#DC2626" fillOpacity="0.06" />
            {[
              [420, 40, 12],
              [564, 48, 13],
              [440, 174, 10],
              [372, 84, 9],
            ].map(([cx, cy, r], idx) => (
              <g key={idx} transform={`translate(${cx} ${cy})`} stroke="#64748B" strokeOpacity="0.3" strokeWidth="1.5" strokeLinecap="round">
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
            [420, 56, 22, '#F59E0B'],
            [562, 46, 18, '#38BDF8'],
            [435, 172, 16, '#60A5FA'],
          ].map(([cx, cy, r, color], idx) => (
            <g key={idx} transform={`translate(${cx} ${cy})`} opacity="0.38">
              {Array.from({ length: 10 }).map((_, rayIdx) => {
                const angle = (rayIdx * Math.PI * 2) / 10;
                const x1 = Math.cos(angle) * (r * 0.35);
                const y1 = Math.sin(angle) * (r * 0.35);
                const x2 = Math.cos(angle) * r;
                const y2 = Math.sin(angle) * r;
                return (
                  <g key={rayIdx}>
                    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth="2" strokeLinecap="round" />
                    <circle cx={x2 * 1.15} cy={y2 * 1.15} r="2.1" fill={color} />
                  </g>
                );
              })}
            </g>
          ))}
        </svg>
      ) : null}

      {patternType === 'blossom' ? (
        <svg viewBox="0 0 600 220" className="h-full w-full" preserveAspectRatio="xMaxYMid slice">
          {[
            [405, 42, 11],
            [455, 28, 9],
            [566, 52, 11],
            [428, 178, 10],
            [562, 174, 8],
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
          <polygon
            points="422,30 428,48 447,48 432,59 438,77 422,66 406,77 412,59 397,48 416,48"
            fill="#F59E0B"
            fillOpacity="0.32"
          />
          <polygon
            points="564,28 568,40 581,40 571,47 575,59 564,52 553,59 557,47 547,40 560,40"
            fill="#EF4444"
            fillOpacity="0.28"
          />
          <polygon
            points="436,162 440,172 451,172 442,178 446,188 436,182 426,188 430,178 421,172 432,172"
            fill="#F59E0B"
            fillOpacity="0.28"
          />
        </svg>
      ) : null}

      {patternType === 'lantern' ? (
        <svg viewBox="0 0 600 220" className="h-full w-full" preserveAspectRatio="xMaxYMid slice">
          <circle cx="426" cy="46" r="2.4" fill="#F59E0B" fillOpacity="0.55" />
          <circle cx="468" cy="24" r="2" fill="#818CF8" fillOpacity="0.5" />
          <circle cx="385" cy="68" r="2" fill="#F59E0B" fillOpacity="0.45" />
          <circle cx="412" cy="176" r="2.2" fill="#818CF8" fillOpacity="0.45" />
        </svg>
      ) : null}

      {patternType === 'gentleman' ? (
        <svg viewBox="0 0 600 220" className="h-full w-full" preserveAspectRatio="xMaxYMid slice">
          <polygon points="390,34 405,46 390,58 375,46" fill="#3B82F6" fillOpacity="0.2" />
          <polygon points="566,170 578,180 566,190 554,180" fill="#64748B" fillOpacity="0.22" />
        </svg>
      ) : null}

      {patternType === 'teacher' ? (
        <svg viewBox="0 0 600 220" className="h-full w-full" preserveAspectRatio="xMaxYMid slice">
          {[
            [408, 42, 10],
            [566, 52, 11],
            [436, 180, 9],
          ].map(([cx, cy, r], idx) => (
            <g key={idx} transform={`translate(${cx} ${cy})`} opacity="0.4">
              <circle cx="0" cy={-r * 0.5} r={r * 0.45} fill="#86EFAC" />
              <circle cx={r * 0.5} cy="0" r={r * 0.45} fill="#4ADE80" />
              <circle cx="0" cy={r * 0.5} r={r * 0.45} fill="#86EFAC" />
              <circle cx={-r * 0.5} cy="0" r={r * 0.45} fill="#4ADE80" />
              <circle cx="0" cy="0" r={r * 0.25} fill="#F59E0B" />
            </g>
          ))}
        </svg>
      ) : null}

      {patternType === 'culture' ? (
        <svg viewBox="0 0 600 220" className="h-full w-full" preserveAspectRatio="xMaxYMid slice">
          <path d="M370,192 Q440,164 510,188 T600,176" fill="none" stroke="#14B8A6" strokeOpacity="0.22" strokeWidth="2.5" />
          <circle cx="420" cy="48" r="18" fill="none" stroke="#14B8A6" strokeOpacity="0.2" strokeWidth="2" />
          <circle cx="562" cy="56" r="12" fill="none" stroke="#38BDF8" strokeOpacity="0.24" strokeWidth="2" />
        </svg>
      ) : null}
    </div>
  );
}
