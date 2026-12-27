import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Camera } from 'lucide-react-native';
import { useAuth } from '../app/AuthContext';
import { uploadAndUpdateAvatar } from '../services/avatarApi';
import { getMobileImageSource, resolveMobilePublicUrl } from '../services/apiClient';
import { getAvatarInitials, hasCustomAvatarUri } from '../utils/contactAvatars';
import { HolidayAvatarFrame } from './HolidayAvatarFrame';

export type EditableMobileAvatarProps = {
  size?: number;
  avatar?: string;
  name?: string;
  showBadge?: boolean;
  showHolidayFrame?: boolean;
  previewFrame?: string | null;
  style?: StyleProp<ViewStyle>;
  onSuccess?: (url: string) => void;
};

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};
const ALLOWED_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif']);

async function normalizeWebAvatarToJpeg(uri: string, sourceFile?: Blob | null): Promise<{ blob: Blob; name: string }> {
  const objectUrl = sourceFile ? URL.createObjectURL(sourceFile) : uri;
  const shouldRevoke = Boolean(sourceFile);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new globalThis.Image();
      if (/^https?:\/\//i.test(objectUrl)) {
        el.crossOrigin = 'anonymous';
      }
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Tệp đã chọn không phải hình ảnh hợp lệ. Vui lòng chọn ảnh JPG, PNG hoặc WEBP.'));
      el.src = objectUrl;
    });
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      throw new Error('Không đọc được kích thước ảnh. Vui lòng chọn ảnh khác.');
    }
    const side = Math.min(srcW, srcH);
    const sx = Math.max(0, Math.round((srcW - side) / 2));
    const sy = Math.max(0, Math.round((srcH - side) / 2));
    const target = Math.min(512, side);
    const canvas = document.createElement('canvas');
    canvas.width = target;
    canvas.height = target;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, target, target);
    ctx.drawImage(img, sx, sy, side, side, 0, 0, target, target);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => (result ? resolve(result) : reject(new Error('Không thể nén ảnh đại diện.'))),
        'image/jpeg',
        0.9,
      );
    });
    return { blob, name: `avatar-${Date.now()}.jpg` };
  } finally {
    if (shouldRevoke) {
      try { URL.revokeObjectURL(objectUrl); } catch { /* ignore */ }
    }
  }
}

export function EditableMobileAvatar({
  size = 46,
  avatar,
  name,
  showBadge = true,
  showHolidayFrame = true,
  previewFrame,
  style,
  onSuccess,
}: EditableMobileAvatarProps) {
  const { user, updateAvatar } = useAuth();
  const [uploading, setUploading] = useState(false);
  const [hovered, setHovered] = useState(false);

  const effectiveAvatar = avatar ?? user?.avatar;
  const imageSource = hasCustomAvatarUri(effectiveAvatar)
    ? getMobileImageSource(resolveMobilePublicUrl(String(effectiveAvatar)))
    : null;

  const chooseAvatar = async () => {
    if (uploading) return;
    try {
      if (Platform.OS !== 'web') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          Alert.alert('Cần quyền truy cập ảnh', 'Cho phép ứng dụng truy cập thư viện ảnh để đổi ảnh đại diện.');
          return;
        }
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.92,
        preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      });

      if (result.canceled || !result.assets?.length) return;
      const image = result.assets[0];

      if (image.mimeType && !image.mimeType.toLowerCase().startsWith('image/')) {
        Alert.alert('Ảnh chưa hợp lệ', 'Vui lòng chọn ảnh JPG, PNG hoặc WEBP.');
        return;
      }

      if (Platform.OS !== 'web' && image.fileSize != null && image.fileSize > MAX_AVATAR_BYTES) {
        Alert.alert('Ảnh quá lớn', 'Kích thước ảnh đại diện tối đa là 5MB.');
        return;
      }

      if (user?.previewMode) {
        Alert.alert('Bản xem trước', 'Không thể tải ảnh đại diện lên máy chủ trong bản xem trước.');
        return;
      }

      setUploading(true);

      let uploadPayload: {
        uri: string;
        name: string;
        mimeType?: string | null;
        size?: number | null;
        file?: Blob | null;
      };

      if (Platform.OS === 'web') {
        const normalized = await normalizeWebAvatarToJpeg(image.uri, image.file);
        uploadPayload = {
          uri: image.uri,
          name: normalized.name,
          mimeType: 'image/jpeg',
          size: normalized.blob.size,
          file: normalized.blob,
        };
      } else {
        const mime = String(image.mimeType || '').toLowerCase();
        const rawExt = String(image.fileName || '').split('.').pop()?.toLowerCase() || '';
        const ext = ALLOWED_EXT_BY_MIME[mime] || (ALLOWED_EXTS.has(rawExt) ? rawExt : 'jpg');
        const safeName = `avatar-${Date.now()}.${ext === 'jpeg' ? 'jpg' : ext}`;
        uploadPayload = {
          uri: image.uri,
          name: safeName,
          mimeType: mime || 'image/jpeg',
          size: image.fileSize,
          file: image.file,
        };
      }

      const updatedAvatar = await uploadAndUpdateAvatar(uploadPayload);

      await updateAvatar(updatedAvatar);
      onSuccess?.(updatedAvatar);
      Alert.alert('Thành công', 'Đã cập nhật ảnh đại diện mới.');
    } catch (error) {
      Alert.alert('Không thể đổi ảnh', error instanceof Error ? error.message : 'Vui lòng thử lại.');
    } finally {
      setUploading(false);
    }
  };

  const overlayIconSize = Math.min(20, Math.max(13, Math.round(size * 0.27)));
  const overlayLabelSize = Math.min(11, Math.max(8, Math.round(size * 0.165)));

  return (
    <Pressable
      onPress={() => { void chooseAvatar(); }}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[
        styles.container,
        { width: size, height: size, borderRadius: size / 2 },
        style,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`Đổi ảnh đại diện cho ${name || user?.name || 'tài khoản'}`}
      accessibilityHint="Rê vào hoặc chạm để chọn ảnh từ thư viện"
    >
      {({ pressed }) => {
        const showOverlay = uploading || (showBadge && (hovered || pressed));
        return (
          <>
            <View style={[styles.avatarBox, { width: size, height: size, borderRadius: size / 2 }]}>
              {imageSource ? (
                <Image source={imageSource} style={[styles.image, { width: size, height: size, borderRadius: size / 2 }]} />
              ) : (
                <Text
                  style={{
                    color: '#FFFFFF',
                    fontWeight: '800',
                    fontSize: Math.max(14, Math.round(size * 0.36)),
                    letterSpacing: 0.4,
                  }}
                >
                  {getAvatarInitials(name || user?.name, 'TK')}
                </Text>
              )}

              {(showBadge || uploading) && (
                <View
                  pointerEvents="none"
                  style={[
                    styles.hoverOverlay,
                    {
                      width: size,
                      height: size,
                      borderRadius: size / 2,
                      opacity: showOverlay ? 1 : 0,
                    },
                  ]}
                >
                  {uploading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <View style={styles.hoverOverlayContent}>
                      <Camera size={overlayIconSize} color="#FFFFFF" strokeWidth={2.2} />
                      <Text
                        numberOfLines={1}
                        style={[styles.hoverOverlayText, { fontSize: overlayLabelSize }]}
                      >
                        Đổi ảnh
                      </Text>
                    </View>
                  )}
                </View>
              )}
            </View>

            {showHolidayFrame && <HolidayAvatarFrame size={size} previewFrame={previewFrame} />}
          </>
        );
      }}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    overflow: 'visible',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarBox: {
    position: 'relative',
    zIndex: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#334155',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  image: {
    resizeMode: 'cover',
  },
  hoverOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
  },
  hoverOverlayContent: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  hoverOverlayText: {
    color: '#FFFFFF',
    fontWeight: '800',
    letterSpacing: -0.2,
    textAlign: 'center',
    includeFontPadding: false,
  },
});
