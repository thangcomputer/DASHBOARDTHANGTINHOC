import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import {
  GIASUTINHOC24H_MASCOTS,
  getGiaSuTinHoc24hMascotById,
  getStageBannerMascotSource,
} from '../../constants/giaSuTinHoc24hMascots';
import { getMobileImageSource } from '../../services/apiClient';
import { useGiaSuTinHoc24hMascotState } from '../../utils/dewMascotStore';

const SIZE_MAP = {
  sm: 48,
  md: 80,
  lg: 112,
} as const;

export type GiaSuTinHoc24hMascotAvatarProps = {
  size?: 'sm' | 'md' | 'lg' | number;
  mascotId?: string;
  customUrl?: string;
  userId?: string;
  framed?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * Ảnh Mascot giọt nước 3D tĩnh (không animation) đồng bộ theo phụ kiện đang mặc hoặc cấu hình linh vật chặng.
 */
export function GiaSuTinHoc24hMascotAvatar({
  size = 'md',
  mascotId,
  customUrl,
  userId,
  framed = false,
  style,
}: GiaSuTinHoc24hMascotAvatarProps) {
  const { equippedMascotId } = useGiaSuTinHoc24hMascotState(userId);
  const presetSource = mascotId ? getStageBannerMascotSource(mascotId) : null;
  const resolved = getGiaSuTinHoc24hMascotById(mascotId !== undefined && mascotId !== '' ? mascotId : equippedMascotId);
  const cleanCustomUrl = String(customUrl || '').trim();
  const [fallbackUsed, setFallbackUsed] = useState(false);

  useEffect(() => {
    setFallbackUsed(false);
  }, [resolved.id, mascotId, cleanCustomUrl]);

  const pixelSize = typeof size === 'number' ? (Number.isFinite(size) ? size : SIZE_MAP.md) : SIZE_MAP[size];
  const source = fallbackUsed
    ? GIASUTINHOC24H_MASCOTS[0].source
    : (cleanCustomUrl ? getMobileImageSource(cleanCustomUrl) : (presetSource || resolved.source));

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
