import { useId } from 'react';
import { useDewMascotAccessory } from '../../../utils/dewMascotAccessory';
import { isGiaSuTinHoc24hAccount } from '../../../utils/giaSuTinHoc24hTheme';

/**
 * Linh vật cảm xúc giọt nước xanh lá GiaSuTinHoc24h (chiếc mũ tốt nghiệp ôm sát đầu).
 * Hỗ trợ phụ kiện toàn app (Kính Lập trình viên, Mũ Phi hành gia, Vương miện Cao thủ MOS).
 */
const MOOD_SRC = {
  // 9 trạng thái chuẩn Mascot Emotion System
  idle: '/mascot/cam-xuc-hoc-bai.webp',
  correct: '/mascot/cam-xuc-vui.webp',
  incorrect: '/mascot/cam-xuc-suy-nghi.webp',
  learning: '/mascot/doc-sach.webp',
  loading: '/mascot/nang-dong.webp',
  completed: '/mascot/om-trai-tim-vui.webp',
  unlocked: '/mascot/tot-nghiep-vui-ve.webp',
  streak: '/mascot/quyet-tam.webp',
  error: '/mascot/cam-xuc-buon.webp',

  // Tương thích ngược các khóa mood hiện có
  studying: '/mascot/doc-sach.webp',
  happy: '/mascot/cam-xuc-vui.webp',
  celebrate: '/mascot/om-trai-tim-vui.webp',
  graduate: '/mascot/tot-nghiep-vui-ve.webp',
  done: '/mascot/hoan-thanh-checklish.webp',
  sad: '/mascot/cam-xuc-buon.webp',
  quit: '/mascot/cam-xuc-khoc.webp',
  offline: '/mascot/Buon_Wifi.webp',
  thinking: '/mascot/cam-xuc-suy-nghi.webp',
  idea: '/mascot/y-tuong.webp',
  determined: '/mascot/quyet-tam.webp',
  determinedSoft: '/mascot/cam-xuc-quyet-tam.webp',
  energy: '/mascot/nang-dong.webp',
  sleepy: '/mascot/ngu-gat.webp',
  connected: '/mascot/ket-noi-thanh-cong.webp',
  cursor: '/mascot/con-tro.webp',
  pointer: '/mascot/con-tro.webp',
  'con-tro': '/mascot/con-tro.webp',

  // Game feedback aliases
  reading: '/mascot/doc-sach.webp',
  cheering: '/mascot/cam-xuc-vui.webp',
  focused: '/mascot/quyet-tam.webp',
  wrong: '/mascot/cam-xuc-suy-nghi.webp',
  hint: '/mascot/y-tuong.webp',
  combo3: '/mascot/cam-xuc-vui.webp',
  combo5: '/mascot/wor-excel-powerpoint-mascot.webp',
  combo10: '/mascot/tot-nghiep-vui-ve.webp',
  victory: '/mascot/hoan-thanh-checklish.webp',
};

const MOOD_LABEL = {
  idle: 'Linh vật GiaSuTinHoc24h đứng chờ vui vẻ',
  correct: 'Linh vật GiaSuTinHoc24h giơ ngón cái mỉm cười',
  incorrect: 'Linh vật GiaSuTinHoc24h suy nghĩ động viên',
  learning: 'Linh vật GiaSuTinHoc24h đang đọc sách học bài',
  loading: 'Linh vật GiaSuTinHoc24h tập trung làm việc',
  completed: 'Linh vật GiaSuTinHoc24h nhảy vui ăn mừng',
  unlocked: 'Linh vật GiaSuTinHoc24h vui mừng mở khóa chủ đề mới',
  streak: 'Linh vật GiaSuTinHoc24h quyết tâm giữ chuỗi ngày',
  error: 'Linh vật GiaSuTinHoc24h hơi buồn khi gặp lỗi',

  studying: 'Linh vật đang học',
  reading: 'Linh vật GiaSuTinHoc24h đang đọc đề bài',
  happy: 'Linh vật vui mừng',
  cheering: 'Linh vật GiaSuTinHoc24h đang cổ vũ ăn mừng',
  celebrate: 'Linh vật ăn mừng',
  graduate: 'Linh vật tốt nghiệp',
  done: 'Linh vật hoàn thành',
  sad: 'Linh vật buồn',
  quit: 'Linh vật tiếc nuối',
  offline: 'Linh vật mất kết nối',
  thinking: 'Linh vật đang suy nghĩ',
  idea: 'Linh vật có ý tưởng',
  determined: 'Linh vật quyết tâm',
  focused: 'Linh vật GiaSuTinHoc24h đang tập trung làm câu khó',
  determinedSoft: 'Linh vật quyết tâm',
  energy: 'Linh vật năng động',
  sleepy: 'Linh vật buồn ngủ',
  connected: 'Linh vật kết nối thành công',
  cursor: 'Linh vật con trỏ cử nhân',
  pointer: 'Linh vật con trỏ cử nhân',
  'con-tro': 'Linh vật con trỏ cử nhân',
};

const MOTION = {
  correct: 'dp-bounce',
  completed: 'dp-bounce',
  unlocked: 'dp-bounce',
  streak: 'dp-bounce',
  loading: 'dp-float',
  learning: 'dp-float',
  incorrect: 'dp-float',
  error: 'dp-droop',
  happy: 'dp-bounce',
  celebrate: 'dp-bounce',
  graduate: 'dp-bounce',
  done: 'dp-bounce',
  energy: 'dp-bounce',
  determined: 'dp-bounce',
  determinedSoft: 'dp-bounce',
  sad: 'dp-droop',
  quit: 'dp-droop',
  offline: 'dp-droop',
  sleepy: 'dp-droop',
  combo3: 'dp-bounce',
  combo5: 'dp-bounce',
  combo10: 'dp-bounce',
  studying: 'dp-float',
  reading: 'dp-float',
  cheering: 'dp-bounce',
  focused: 'dp-bounce',
  victory: 'dp-bounce',
  hint: 'dp-float',
  wrong: 'dp-float',
};

function MascotAccessoryOverlay({ accessoryId = '' }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!accessoryId) return null;

  if (accessoryId === 'dev_glasses') {
    return (
      <svg
        viewBox="0 0 100 100"
        fill="none"
        className="pointer-events-none absolute inset-0 z-10 h-full w-full drop-shadow-[0_2px_4px_rgba(15,23,42,0.22)]"
        aria-hidden="true"
      >
        <rect x="27" y="42" width="19" height="14" rx="5" fill="#0F172A" fillOpacity="0.14" stroke="#0F172A" strokeWidth="3.2" />
        <rect x="54" y="42" width="19" height="14" rx="5" fill="#0F172A" fillOpacity="0.14" stroke="#0F172A" strokeWidth="3.2" />
        <path d="M46 47.5H54" stroke="#0F172A" strokeWidth="3" strokeLinecap="round" />
        <path d="M22 46L27 47.5" stroke="#0F172A" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M73 47.5L78 46" stroke="#0F172A" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M31 45.5L38 45.5" stroke="#67E8F9" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
        <path d="M58 45.5L65 45.5" stroke="#67E8F9" strokeWidth="1.6" strokeLinecap="round" opacity="0.85" />
      </svg>
    );
  }

  if (accessoryId === 'astronaut_helmet') {
    const rimId = `dew-astro-rim-${uid}`;
    const visorId = `dew-astro-visor-${uid}`;
    return (
      <svg
        viewBox="0 0 100 100"
        fill="none"
        className="pointer-events-none absolute inset-0 z-10 h-full w-full drop-shadow-[0_3px_6px_rgba(14,165,233,0.28)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={rimId} x1="12" y1="8" x2="88" y2="92" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="60%" stopColor="#E0F2FE" />
            <stop offset="100%" stopColor="#94A3B8" />
          </linearGradient>
          <linearGradient id={visorId} x1="20" y1="18" x2="78" y2="75" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.35" />
            <stop offset="50%" stopColor="#38BDF8" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.22" />
          </linearGradient>
        </defs>
        <circle cx="50" cy="48" r="41" fill={`url(#${visorId})`} stroke={`url(#${rimId})`} strokeWidth="5.5" />
        <path d="M27 25C33 17 44 13 55 14" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" opacity="0.8" />
        <rect x="26" y="81" width="48" height="10" rx="5" fill="#F8FAFC" stroke="#38BDF8" strokeWidth="2" />
        <circle cx="34" cy="86" r="2" fill="#0EA5E9" />
        <circle cx="66" cy="86" r="2" fill="#0EA5E9" />
      </svg>
    );
  }

  if (accessoryId === 'mos_crown') {
    const crownId = `dew-crown-${uid}`;
    return (
      <svg
        viewBox="0 0 100 100"
        fill="none"
        className="pointer-events-none absolute inset-0 z-10 h-full w-full drop-shadow-[0_3px_6px_rgba(217,119,6,0.42)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={crownId} x1="30" y1="2" x2="70" y2="30" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="50%" stopColor="#FACC15" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
        </defs>
        <path
          d="M28 24L25 8L39 17L50 4L61 17L75 8L72 24H28Z"
          fill={`url(#${crownId})`}
          stroke="#FFFBEB"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <rect x="27" y="22.5" width="46" height="5" rx="2.5" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.2" />
        <circle cx="50" cy="17" r="2.6" fill="#10B981" stroke="#FFFFFF" strokeWidth="1" />
        <circle cx="37" cy="19.5" r="2" fill="#0EA5E9" stroke="#FFFFFF" strokeWidth="0.9" />
        <circle cx="63" cy="19.5" r="2" fill="#F43F5E" stroke="#FFFFFF" strokeWidth="0.9" />
      </svg>
    );
  }

  return null;
}

export default function Mascot({
  mood = 'idle',
  emotion,
  size = 96,
  accessory,
  hideAccessory = false,
  className = '',
}) {
  const requested = emotion || mood || 'idle';
  const key = MOOD_SRC[requested] ? requested : 'idle';
  const src = MOOD_SRC[key];
  const motion = MOTION[key] || 'dp-float';
  const equippedAccessory = useDewMascotAccessory();
  const isGiaSuTinHoc24h = isGiaSuTinHoc24hAccount();
  const activeAccessory = hideAccessory
    ? ''
    : (accessory !== undefined ? String(accessory || '') : (isGiaSuTinHoc24h ? equippedAccessory : ''));

  return (
    <span
      data-mascot-emotion={key}
      data-mascot-accessory={activeAccessory || undefined}
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${className}`}
      style={{ width: size, height: size }}
    >
      <img
        src={src}
        alt={MOOD_LABEL[key] || 'Linh vật GiaSuTinHoc24h'}
        width={size}
        height={size}
        className={`h-full w-full object-contain select-none ${motion}`}
        draggable={false}
        decoding="async"
      />
      <MascotAccessoryOverlay accessoryId={activeAccessory} />
    </span>
  );
}

export { MOOD_SRC, MOOD_LABEL };
