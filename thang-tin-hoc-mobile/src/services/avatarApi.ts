import { mobileApiRequest, resolveMobilePublicUrl } from './apiClient';
import { appendMobileFormDataFile, normalizeAvatarUploadMeta } from '../utils/mobileFormData';

export type AvatarUpload = {
  uri: string;
  name: string;
  mimeType?: string | null;
  size?: number | null;
  file?: Blob | null;
};

export async function uploadAndUpdateAvatar(image: AvatarUpload) {
  if (image.size != null && image.size > 5 * 1024 * 1024) {
    throw new Error('Ảnh đại diện tối đa 5MB.');
  }
  if (image.mimeType && !image.mimeType.toLowerCase().startsWith('image/')) {
    throw new Error('Vui lòng chọn tệp hình ảnh JPG, PNG hoặc WEBP.');
  }

  const meta = normalizeAvatarUploadMeta({
    name: image.name,
    mimeType: image.mimeType,
  });

  const formData = new FormData();
  await appendMobileFormDataFile(formData, 'file', {
    uri: image.uri,
    name: meta.name,
    mimeType: meta.mimeType,
    file: image.file,
  });
  const upload = await mobileApiRequest<{
    success?: boolean;
    data?: { url?: string; fileUrl?: string };
    message?: string;
  }>('/files/upload?category=avatars', { method: 'POST', body: formData });
  const avatarPath = upload.data?.url || upload.data?.fileUrl;
  if (!upload.success || !avatarPath) {
    throw new Error(upload.message || 'Máy chủ không trả về ảnh đã tải lên.');
  }

  const updated = await mobileApiRequest<{ success?: boolean; avatar?: string; message?: string }>('/auth/avatar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ avatar: avatarPath }),
  });
  if (!updated.success || !updated.avatar) {
    throw new Error(updated.message || 'Máy chủ không xác nhận đã cập nhật ảnh đại diện.');
  }
  return resolveMobilePublicUrl(updated.avatar);
}
