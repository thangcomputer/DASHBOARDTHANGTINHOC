import { useId } from 'react';

const VALID_TIERS = new Set(['bronze', 'silver', 'gold', 'platinum', 'diamond']);

const TIER_LABELS = {
  bronze: 'Huy hiệu hạng Đồng',
  silver: 'Huy hiệu hạng Bạc',
  gold: 'Huy hiệu hạng Vàng',
  platinum: 'Huy hiệu hạng Bạch kim',
  diamond: 'Huy hiệu hạng Kim cương',
};

/**
 * Huy hiệu hạng SVG đa lớp đổ bóng kim loại & pha lê dành riêng cho Bảng xếp hạng tuần GiaSuTinHoc24h.
 * Hỗ trợ 5 bậc: bronze (Đồng), silver (Bạc), gold (Vàng), platinum (Bạch kim), diamond (Kim cương).
 */
export default function RankBadgeIcon({
  tier = 'bronze',
  size = 44,
  active = false,
  className = '',
}) {
  const safeTier = VALID_TIERS.has(tier) ? tier : 'bronze';
  const rawId = useId();
  const uid = `dew_rb_${safeTier}_${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const label = TIER_LABELS[safeTier];

  const glowStyle = active
    ? { filter: 'drop-shadow(0 3px 6px rgba(245, 158, 11, 0.32))' }
    : { filter: 'drop-shadow(0 2px 3px rgba(15, 23, 42, 0.16))' };

  if (safeTier === 'bronze') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        role="img"
        aria-label={label}
        className={`shrink-0 select-none ${className}`}
        style={glowStyle}
      >
        <defs>
          <linearGradient id={`${uid}_outer`} x1="10" y1="6" x2="54" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FCD34D" />
            <stop offset="28%" stopColor="#F59E0B" />
            <stop offset="68%" stopColor="#B45309" />
            <stop offset="100%" stopColor="#78350F" />
          </linearGradient>
          <linearGradient id={`${uid}_groove`} x1="14" y1="10" x2="50" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#78350F" />
            <stop offset="50%" stopColor="#92400E" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
          <linearGradient id={`${uid}_face`} x1="16" y1="12" x2="48" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FBBF77" />
            <stop offset="38%" stopColor="#D97706" />
            <stop offset="78%" stopColor="#B45309" />
            <stop offset="100%" stopColor="#7C2D12" />
          </linearGradient>
          <linearGradient id={`${uid}_emboss`} x1="22" y1="18" x2="42" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF3C7" />
            <stop offset="45%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#9A3412" />
          </linearGradient>
          <linearGradient id={`${uid}_sheen`} x1="12" y1="8" x2="46" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.45" />
            <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Outer metallic bronze shield */}
        <path
          d="M32 4.5L54 11.2C55.7 11.7 56.8 13.3 56.8 15.1V31.2C56.8 44.2 46.7 54 33.4 59.3C32.5 59.6 31.5 59.6 30.6 59.3C17.3 54 7.2 44.2 7.2 31.2V15.1C7.2 13.3 8.3 11.7 10 11.2L32 4.5Z"
          fill={`url(#${uid}_outer)`}
          stroke="#78350F"
          strokeWidth="1.2"
        />
        {/* Top metallic edge highlight */}
        <path
          d="M32 6.3L52.6 12.6C53.9 13 54.8 14.1 54.8 15.5V22.5C47.5 18.2 39.8 15.8 32 15.8C24.2 15.8 16.5 18.2 9.2 22.5V15.5C9.2 14.1 10.1 13 11.4 12.6L32 6.3Z"
          fill={`url(#${uid}_sheen)`}
        />
        {/* Recessed bevel groove */}
        <path
          d="M32 10.2L49.5 15.5C50.7 15.9 51.5 17 51.5 18.3V31C51.5 41.3 43.3 49.4 32.8 53.7C32.3 53.9 31.7 53.9 31.2 53.7C20.7 49.4 12.5 41.3 12.5 31V18.3C12.5 17 13.3 15.9 14.5 15.5L32 10.2Z"
          fill={`url(#${uid}_groove)`}
        />
        {/* Inner bronze plate */}
        <path
          d="M32 12.5L47.7 17.3C48.6 17.6 49.2 18.4 49.2 19.4V30.8C49.2 39.9 41.9 47.2 32.5 51.1C32.2 51.2 31.8 51.2 31.5 51.1C22.1 47.2 14.8 39.9 14.8 30.8V19.4C14.8 18.4 15.4 17.6 16.3 17.3L32 12.5Z"
          fill={`url(#${uid}_face)`}
          stroke="#FDE68A"
          strokeOpacity="0.45"
          strokeWidth="1"
        />
        {/* Embossed #1 shadow */}
        <text
          x="32.4"
          y="34.8"
          textAnchor="middle"
          fill="#6B2108"
          fillOpacity="0.65"
          fontSize="18.5"
          fontWeight="900"
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          #1
        </text>
        {/* Embossed #1 highlight */}
        <text
          x="31.8"
          y="34"
          textAnchor="middle"
          fill={`url(#${uid}_emboss)`}
          stroke="#78350F"
          strokeWidth="0.7"
          fontSize="18.5"
          fontWeight="900"
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          #1
        </text>
        {/* Embossed star under #1 */}
        <path
          d="M32 37.6L33.9 41.4L38.1 42L35 44.9L35.8 49L32 47L28.2 49L29 44.9L25.9 42L30.1 41.4L32 37.6Z"
          fill={`url(#${uid}_emboss)`}
          stroke="#78350F"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
        {/* Crisp top-right specular sparkle */}
        <path
          d="M42.8 17.2L43.9 20.1L46.8 21.2L43.9 22.3L42.8 25.2L41.7 22.3L38.8 21.2L41.7 20.1L42.8 17.2Z"
          fill="#FFFBEB"
          fillOpacity="0.95"
        />
      </svg>
    );
  }

  if (safeTier === 'silver') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        role="img"
        aria-label={label}
        className={`shrink-0 select-none ${className}`}
        style={glowStyle}
      >
        <defs>
          <linearGradient id={`${uid}_outer`} x1="10" y1="5" x2="54" y2="59" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="28%" stopColor="#E2E8F0" />
            <stop offset="68%" stopColor="#94A3B8" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
          <linearGradient id={`${uid}_groove`} x1="14" y1="10" x2="50" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#475569" />
            <stop offset="50%" stopColor="#64748B" />
            <stop offset="100%" stopColor="#CBD5E1" />
          </linearGradient>
          <linearGradient id={`${uid}_face`} x1="14" y1="12" x2="50" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="45%" stopColor="#CBD5E1" />
            <stop offset="82%" stopColor="#94A3B8" />
            <stop offset="100%" stopColor="#64748B" />
          </linearGradient>
          <linearGradient id={`${uid}_diag`} x1="14" y1="14" x2="48" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="35%" stopColor="#FFFFFF" stopOpacity="0.72" />
            <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <clipPath id={`${uid}_clip`}>
            <path d="M32 12.5L47.7 17.3C48.6 17.6 49.2 18.4 49.2 19.4V30.8C49.2 39.9 41.9 47.2 32.5 51.1C32.2 51.2 31.8 51.2 31.5 51.1C22.1 47.2 14.8 39.9 14.8 30.8V19.4C14.8 18.4 15.4 17.6 16.3 17.3L32 12.5Z" />
          </clipPath>
        </defs>

        {/* Outer polished steel shield */}
        <path
          d="M32 4.5L54 11.2C55.7 11.7 56.8 13.3 56.8 15.1V31.2C56.8 44.2 46.7 54 33.4 59.3C32.5 59.6 31.5 59.6 30.6 59.3C17.3 54 7.2 44.2 7.2 31.2V15.1C7.2 13.3 8.3 11.7 10 11.2L32 4.5Z"
          fill={`url(#${uid}_outer)`}
          stroke="#64748B"
          strokeWidth="1.2"
        />
        {/* Recessed bevel */}
        <path
          d="M32 10.2L49.5 15.5C50.7 15.9 51.5 17 51.5 18.3V31C51.5 41.3 43.3 49.4 32.8 53.7C32.3 53.9 31.7 53.9 31.2 53.7C20.7 49.4 12.5 41.3 12.5 31V18.3C12.5 17 13.3 15.9 14.5 15.5L32 10.2Z"
          fill={`url(#${uid}_groove)`}
        />
        {/* Inner brushed silver face */}
        <path
          d="M32 12.5L47.7 17.3C48.6 17.6 49.2 18.4 49.2 19.4V30.8C49.2 39.9 41.9 47.2 32.5 51.1C32.2 51.2 31.8 51.2 31.5 51.1C22.1 47.2 14.8 39.9 14.8 30.8V19.4C14.8 18.4 15.4 17.6 16.3 17.3L32 12.5Z"
          fill={`url(#${uid}_face)`}
          stroke="#FFFFFF"
          strokeOpacity="0.8"
          strokeWidth="1"
        />
        {/* Diagonal mirror sheen bands */}
        <g clipPath={`url(#${uid}_clip)`}>
          <polygon points="10,42 42,10 52,16 18,50" fill={`url(#${uid}_diag)`} />
          <polygon points="24,52 52,24 56,30 30,56" fill="#FFFFFF" fillOpacity="0.28" />
        </g>
        {/* Sharp specular glints */}
        <path
          d="M46.5 14.2L47.8 17.7L51.3 19L47.8 20.3L46.5 23.8L45.2 20.3L41.7 19L45.2 17.7L46.5 14.2Z"
          fill="#FFFFFF"
        />
        <path
          d="M21 43.2L21.8 45.2L23.8 46L21.8 46.8L21 48.8L20.2 46.8L18.2 46L20.2 45.2L21 43.2Z"
          fill="#FFFFFF"
          fillOpacity="0.9"
        />
      </svg>
    );
  }

  if (safeTier === 'gold') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        role="img"
        aria-label={label}
        className={`shrink-0 select-none ${className}`}
        style={glowStyle}
      >
        <defs>
          <linearGradient id={`${uid}_outer`} x1="10" y1="5" x2="54" y2="59" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF9C3" />
            <stop offset="25%" stopColor="#FEF08A" />
            <stop offset="60%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <linearGradient id={`${uid}_groove`} x1="14" y1="10" x2="50" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#B45309" />
            <stop offset="50%" stopColor="#D97706" />
            <stop offset="100%" stopColor="#FDE047" />
          </linearGradient>
          <linearGradient id={`${uid}_face`} x1="15" y1="12" x2="49" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="42%" stopColor="#FBBF24" />
            <stop offset="78%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
          <linearGradient id={`${uid}_crown`} x1="20" y1="22" x2="44" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF9C3" />
            <stop offset="48%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
        </defs>

        {/* Outer pure gold shield */}
        <path
          d="M32 4.5L54 11.2C55.7 11.7 56.8 13.3 56.8 15.1V31.2C56.8 44.2 46.7 54 33.4 59.3C32.5 59.6 31.5 59.6 30.6 59.3C17.3 54 7.2 44.2 7.2 31.2V15.1C7.2 13.3 8.3 11.7 10 11.2L32 4.5Z"
          fill={`url(#${uid}_outer)`}
          stroke="#B45309"
          strokeWidth="1.2"
        />
        {/* Recessed gold bevel */}
        <path
          d="M32 10.2L49.5 15.5C50.7 15.9 51.5 17 51.5 18.3V31C51.5 41.3 43.3 49.4 32.8 53.7C32.3 53.9 31.7 53.9 31.2 53.7C20.7 49.4 12.5 41.3 12.5 31V18.3C12.5 17 13.3 15.9 14.5 15.5L32 10.2Z"
          fill={`url(#${uid}_groove)`}
        />
        {/* Inner gleaming gold face */}
        <path
          d="M32 12.5L47.7 17.3C48.6 17.6 49.2 18.4 49.2 19.4V30.8C49.2 39.9 41.9 47.2 32.5 51.1C32.2 51.2 31.8 51.2 31.5 51.1C22.1 47.2 14.8 39.9 14.8 30.8V19.4C14.8 18.4 15.4 17.6 16.3 17.3L32 12.5Z"
          fill={`url(#${uid}_face)`}
          stroke="#FEF9C3"
          strokeOpacity="0.85"
          strokeWidth="1"
        />
        {/* Subtle left bright half sheen */}
        <path
          d="M32 13V50.5C22.8 46.7 15.5 39.7 15.5 30.8V19.5C15.5 18.7 16 18 16.8 17.8L32 13Z"
          fill="#FEF9C3"
          fillOpacity="0.22"
        />
        {/* Embossed crown drop shadow */}
        <path
          d="M22.8 37.5L19.6 25.8L26.9 30.4L32.4 22.3L37.9 30.4L45.2 25.8L42 37.5H22.8Z"
          fill="#92400E"
          fillOpacity="0.4"
          strokeLinejoin="round"
        />
        {/* Embossed 3-peak royal crown */}
        <path
          d="M22.2 36.4L19 24.8L26.5 29.4L32 21.2L37.5 29.4L45 24.8L41.8 36.4H22.2Z"
          fill={`url(#${uid}_crown)`}
          stroke="#92400E"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <rect
          x="22.4"
          y="37.8"
          width="19.2"
          height="3.8"
          rx="1.6"
          fill={`url(#${uid}_crown)`}
          stroke="#92400E"
          strokeWidth="1.3"
        />
        {/* Specular star glints */}
        <path
          d="M46.4 15L47.7 18.3L51 19.6L47.7 20.9L46.4 24.2L45.1 20.9L41.8 19.6L45.1 18.3L46.4 15Z"
          fill="#FFFFFF"
        />
        <path
          d="M32 53.2L32.7 55.2L34.7 55.9L32.7 56.6L32 58.6L31.3 56.6L29.3 55.9L31.3 55.2L32 53.2Z"
          fill="#FEF9C3"
          fillOpacity="0.95"
        />
      </svg>
    );
  }

  if (safeTier === 'platinum') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        role="img"
        aria-label={label}
        className={`shrink-0 select-none ${className}`}
        style={glowStyle}
      >
        <defs>
          <linearGradient id={`${uid}_rim`} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F5D0FE" />
            <stop offset="28%" stopColor="#E0F2FE" />
            <stop offset="60%" stopColor="#67E8F9" />
            <stop offset="100%" stopColor="#A5B4FC" />
          </linearGradient>
          <linearGradient id={`${uid}_table`} x1="16" y1="14" x2="48" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="32%" stopColor="#E0F2FE" />
            <stop offset="66%" stopColor="#67E8F9" />
            <stop offset="100%" stopColor="#A5B4FC" />
          </linearGradient>
          <linearGradient id={`${uid}_facetL`} x1="12" y1="16" x2="32" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#BAE6FD" />
            <stop offset="100%" stopColor="#93C5FD" />
          </linearGradient>
          <linearGradient id={`${uid}_facetR`} x1="32" y1="16" x2="52" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#A7F3D0" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#C4B5FD" />
          </linearGradient>
        </defs>

        {/* Outer iridescent pearl crystal hexagon */}
        <path
          d="M30.2 5.4C31.3 4.8 32.7 4.8 33.8 5.4L54.6 17.4C55.7 18 56.4 19.2 56.4 20.5V43.5C56.4 44.8 55.7 46 54.6 46.6L33.8 58.6C32.7 59.2 31.3 59.2 30.2 58.6L9.4 46.6C8.3 46 7.6 44.8 7.6 43.5V20.5C7.6 19.2 8.3 18 9.4 17.4L30.2 5.4Z"
          fill={`url(#${uid}_rim)`}
          stroke="#94A3B8"
          strokeOpacity="0.55"
          strokeWidth="1.1"
        />
        {/* Recessed bevel rim */}
        <polygon
          points="32,10.5 51,21.5 51,42.5 32,53.5 13,42.5 13,21.5"
          fill="#E0F2FE"
          fillOpacity="0.65"
          stroke="#FFFFFF"
          strokeOpacity="0.7"
          strokeWidth="1"
        />
        {/* 3D faceted crystal slopes */}
        <polygon points="32,12 49.5,22 42.5,26 32,20" fill="#FFFFFF" fillOpacity="0.85" />
        <polygon points="32,12 32,20 21.5,26 14.5,22" fill="#E0F2FE" fillOpacity="0.9" />
        <polygon points="14.5,22 21.5,26 21.5,38 14.5,42" fill={`url(#${uid}_facetL)`} />
        <polygon points="49.5,22 49.5,42 42.5,38 42.5,26" fill={`url(#${uid}_facetR)`} />
        <polygon points="14.5,42 21.5,38 32,44 32,52" fill="#67E8F9" fillOpacity="0.82" />
        <polygon points="49.5,42 32,52 32,44 42.5,38" fill="#A5B4FC" fillOpacity="0.88" />
        {/* Elevated central crystal hexagon table */}
        <polygon
          points="32,20 42.5,26 42.5,38 32,44 21.5,38 21.5,26"
          fill={`url(#${uid}_table)`}
          stroke="#FFFFFF"
          strokeWidth="1.2"
        />
        {/* Specular diagonal reflection across crystal table */}
        <polygon
          points="22.5,35.5 36.5,22.8 41.5,25.8 26.8,39.8"
          fill="#FFFFFF"
          fillOpacity="0.52"
        />
        {/* Top-left bright pearl sparkle */}
        <path
          d="M32 10.6L32.8 12.8L35 13.6L32.8 14.4L32 16.6L31.2 14.4L29 13.6L31.2 12.8L32 10.6Z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }

  // diamond (Kim cương)
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      role="img"
      aria-label={label}
      className={`shrink-0 select-none ${className}`}
      style={glowStyle}
    >
      <defs>
        <linearGradient id={`${uid}_outer`} x1="8" y1="8" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#BAE6FD" />
          <stop offset="35%" stopColor="#7DD3FC" />
          <stop offset="68%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#A855F7" />
        </linearGradient>
        <linearGradient id={`${uid}_crownL`} x1="12" y1="12" x2="36" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="52%" stopColor="#BAE6FD" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
        <linearGradient id={`${uid}_crownR`} x1="32" y1="12" x2="54" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0E7FF" />
          <stop offset="55%" stopColor="#A78BFA" />
          <stop offset="100%" stopColor="#9333EA" />
        </linearGradient>
        <linearGradient id={`${uid}_pavL`} x1="10" y1="26" x2="34" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="60%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#4F46E5" />
        </linearGradient>
        <linearGradient id={`${uid}_pavC`} x1="22" y1="26" x2="42" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7DD3FC" />
          <stop offset="52%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#7C3AED" />
        </linearGradient>
        <linearGradient id={`${uid}_pavR`} x1="32" y1="26" x2="54" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C084FC" />
          <stop offset="55%" stopColor="#9333EA" />
          <stop offset="100%" stopColor="#6D28D9" />
        </linearGradient>
      </defs>

      {/* Outer luminous crystal diamond silhouette */}
      <path
        d="M17.2 10H46.8C47.7 10 48.6 10.4 49.2 11.2L58.4 23.6C59.2 24.7 59.1 26.2 58.3 27.2L33.9 56.6C32.9 57.8 31.1 57.8 30.1 56.6L5.7 27.2C4.9 26.2 4.8 24.7 5.6 23.6L14.8 11.2C15.4 10.4 16.3 10 17.2 10Z"
        fill={`url(#${uid}_outer)`}
        stroke="#4F46E5"
        strokeOpacity="0.55"
        strokeWidth="1.2"
      />
      {/* Left & center-left bright crown facets */}
      <polygon points="18.2,13 32,13 22,25.5 9.5,25.5" fill={`url(#${uid}_crownL)`} />
      <polygon points="32,13 45.8,13 42,25.5 22,25.5" fill="#E0F2FE" fillOpacity="0.92" />
      <polygon points="45.8,13 54.5,25.5 42,25.5" fill={`url(#${uid}_crownR)`} />

      {/* Lower pavilion facets */}
      <polygon points="9.5,25.5 22,25.5 32,53.2" fill={`url(#${uid}_pavL)`} />
      <polygon points="22,25.5 42,25.5 32,53.2" fill={`url(#${uid}_pavC)`} />
      <polygon points="42,25.5 54.5,25.5 32,53.2" fill={`url(#${uid}_pavR)`} />

      {/* Crisp white crown edge reflection & facet ridge lines */}
      <polyline
        points="9.5,25.5 54.5,25.5"
        stroke="#FFFFFF"
        strokeOpacity="0.88"
        strokeWidth="1.3"
      />
      <polyline
        points="18.2,13 22,25.5 32,53.2 42,25.5 45.8,13"
        stroke="#FFFFFF"
        strokeOpacity="0.65"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <polygon points="18.2,13 45.8,13 42,16.5 22,16.5" fill="#FFFFFF" fillOpacity="0.62" />

      {/* Sharp diamond sparkles on upper edges */}
      <path
        d="M47.8 7.4L49.3 11.4L53.3 12.9L49.3 14.4L47.8 18.4L46.3 14.4L42.3 12.9L46.3 11.4L47.8 7.4Z"
        fill="#FFFFFF"
      />
      <path
        d="M22.2 19.6L23.4 22.8L26.6 24L23.4 25.2L22.2 28.4L21 25.2L17.8 24L21 22.8L22.2 19.6Z"
        fill="#FFFFFF"
        fillOpacity="0.95"
      />
    </svg>
  );
}
