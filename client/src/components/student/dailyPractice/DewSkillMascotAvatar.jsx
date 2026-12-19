import { useEffect, useState } from 'react';
import {
  DEFAULT_DEWSKILL_MASCOT_IMAGE,
  getDewSkillMascotById,
} from '../../../constants/dewskillMascots';
import { useDewSkillMascotState } from '../../../utils/dewMascotAccessory';

const SIZE_CLASSES = {
  sm: 'w-12 h-12',
  md: 'w-20 h-20',
  lg: 'w-28 h-28',
};

/**
 * Ảnh Mascot giọt nước 3D tĩnh (không animation) đồng bộ theo phụ kiện đang trang bị của tài khoản DewSkill.
 */
export default function DewSkillMascotAvatar({
  size = 'md',
  mascotId,
  framed = false,
  blendOnLight: _blendOnLight = false,
  className = '',
  imgClassName = '',
  alt,
}) {
  const { equippedMascotId } = useDewSkillMascotState();
  const resolved = getDewSkillMascotById(mascotId !== undefined ? mascotId : equippedMascotId);
  const [fallbackUsed, setFallbackUsed] = useState(false);

  useEffect(() => {
    setFallbackUsed(false);
  }, [resolved.image]);

  const isNumericSize = typeof size === 'number' && Number.isFinite(size);
  const sizeClass = isNumericSize ? '' : (SIZE_CLASSES[size] || SIZE_CLASSES.md);
  const inlineStyle = isNumericSize ? { width: size, height: size } : undefined;
  const imgSrc = fallbackUsed ? DEFAULT_DEWSKILL_MASCOT_IMAGE : resolved.image;
  const frameClass = framed
    ? 'drop-shadow-[0_6px_12px_rgba(15,23,42,0.14)]'
    : '';

  return (
    <span
      data-dewskill-mascot-id={resolved.id}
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
