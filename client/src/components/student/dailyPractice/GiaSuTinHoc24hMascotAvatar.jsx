import { useEffect, useState } from 'react';
import {
  DEFAULT_GIASUTINHOC24H_MASCOT_IMAGE,
  getGiaSuTinHoc24hMascotById,
} from '../../../constants/giaSuTinHoc24hMascots';
import { getStageBannerMascotPreset } from '../../../../../shared/dailyPractice/stageBannerTheme.mjs';
import { resolveMediaUrl } from '../../../services/api';
import { useGiaSuTinHoc24hMascotState } from '../../../utils/dewMascotAccessory';

const SIZE_CLASSES = {
  sm: 'w-12 h-12',
  md: 'w-20 h-20',
  lg: 'w-28 h-28',
};

/**
 * Ảnh Mascot giọt nước 3D tĩnh (không animation) đồng bộ theo phụ kiện đang trang bị hoặc cấu hình linh vật từng chặng.
 */
export default function GiaSuTinHoc24hMascotAvatar({
  size = 'md',
  mascotId,
  customUrl = '',
  framed = false,
  blendOnLight: _blendOnLight = false,
  className = '',
  imgClassName = '',
  alt,
}) {
  const { equippedMascotId } = useGiaSuTinHoc24hMascotState();
  const explicitPreset = mascotId ? getStageBannerMascotPreset(mascotId) : null;
  const resolved = explicitPreset
    ? { id: explicitPreset.id, name: explicitPreset.label, image: explicitPreset.image }
    : getGiaSuTinHoc24hMascotById(mascotId !== undefined && mascotId !== '' ? mascotId : equippedMascotId);

  const cleanCustomUrl = String(customUrl || '').trim();
  const resolvedCustomSrc = cleanCustomUrl ? (resolveMediaUrl(cleanCustomUrl) || cleanCustomUrl) : '';
  const targetSrc = resolvedCustomSrc || resolved.image || DEFAULT_GIASUTINHOC24H_MASCOT_IMAGE;
  const [fallbackUsed, setFallbackUsed] = useState(false);

  useEffect(() => {
    setFallbackUsed(false);
  }, [targetSrc]);

  const isNumericSize = typeof size === 'number' && Number.isFinite(size);
  const sizeClass = isNumericSize ? '' : (SIZE_CLASSES[size] || SIZE_CLASSES.md);
  const inlineStyle = isNumericSize ? { width: size, height: size } : undefined;
  const imgSrc = fallbackUsed ? DEFAULT_GIASUTINHOC24H_MASCOT_IMAGE : targetSrc;
  const frameClass = framed
    ? 'drop-shadow-[0_6px_12px_rgba(15,23,42,0.16)]'
    : '';

  return (
    <span
      data-dewskill-mascot-id={resolvedCustomSrc ? 'custom' : resolved.id}
      style={inlineStyle}
      className={`inline-flex shrink-0 items-center justify-center select-none ${sizeClass} ${frameClass} ${className}`.trim()}
    >
      <img
        src={imgSrc}
        alt={alt || `Mascot GiaSuTinHoc24h · ${resolved.name}`}
        draggable={false}
        onError={() => {
          if (!fallbackUsed) setFallbackUsed(true);
        }}
        className={`w-full h-full object-contain select-none ${imgClassName}`.trim()}
      />
    </span>
  );
}
