import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { DEWSKILL_MASCOTS, getDewSkillMascotById } from '../../constants/dewskillMascots';
import { useDewSkillMascotState } from '../../utils/dewMascotStore';

const SIZE_MAP = {
  sm: 48,
  md: 80,
  lg: 112,
} as const;

export type DewSkillMascotAvatarProps = {
  size?: 'sm' | 'md' | 'lg' | number;
  mascotId?: string;
  userId?: string;
  framed?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * Ảnh Mascot giọt nước 3D tĩnh (không animation) đồng bộ theo phụ kiện đang mặc của tài khoản DewSkill.
 */
export function DewSkillMascotAvatar({
  size = 'md',
  mascotId,
  userId,
  framed = false,
  style,
}: DewSkillMascotAvatarProps) {
  const { equippedMascotId } = useDewSkillMascotState(userId);
  const resolved = getDewSkillMascotById(mascotId !== undefined ? mascotId : equippedMascotId);
  const [fallbackUsed, setFallbackUsed] = useState(false);

  useEffect(() => {
    setFallbackUsed(false);
  }, [resolved.id]);

  const pixelSize = typeof size === 'number' ? (Number.isFinite(size) ? size : SIZE_MAP.md) : SIZE_MAP[size];
  const source = fallbackUsed ? DEWSKILL_MASCOTS[0].source : resolved.source;

  return (
    <View
      style={[
        styles.base,
        { width: pixelSize, height: pixelSize },
        framed && styles.framed,
        style,
      ]}
    >
      <Image
        source={source}
        style={{ width: pixelSize, height: pixelSize }}
        resizeMode="contain"
        onError={() => {
          if (!fallbackUsed) setFallbackUsed(true);
        }}
        accessibilityLabel={`Mascot GiaSuTinHoc24h ${resolved.name}`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  framed: {
    backgroundColor: 'transparent',
  },
});
