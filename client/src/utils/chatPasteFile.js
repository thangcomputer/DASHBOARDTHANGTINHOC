const CHAT_IMAGE_EXT_RE = /\.(jpe?g|png|gif|webp)$/i;
export const CHAT_ALLOWED_FILE_EXT_RE = /\.(jpe?g|png|gif|webp|pdf|docx?|xlsx?|pptx?|zip|rar|7z|txt|mp4|webm|mp3|wav)$/i;
export const MAX_CHAT_UPLOAD_BYTES = 10 * 1024 * 1024;

export function isChatImageFile(file) {
  if (!file) return false;
  const mime = String(file.type || '').toLowerCase();
  if (mime.startsWith('image/')) return true;
  return CHAT_IMAGE_EXT_RE.test(String(file.name || ''));
}

function normalizePastedFile(file) {
  if (!file) return null;
  if (file.type) return file;
  try {
    return new File([file], file.name || 'clipboard-file', {
      type: 'application/octet-stream',
      lastModified: file.lastModified || Date.now(),
    });
  } catch {
    return file;
  }
}

/**
 * Trích xuất file từ sự kiện dán (Ctrl+V): hỗ trợ cả ảnh clipboard lẫn file copy từ Explorer/Finder.
 * Trả về null nếu người dùng đang dán văn bản thuần.
 */
export function extractClipboardChatFile(clipboardData) {
  if (!clipboardData) return null;

  const files = clipboardData.files;
  if (files && files.length > 0 && files[0]) {
    return normalizePastedFile(files[0]);
  }

  const items = clipboardData.items;
  if (!items || !items.length) return null;

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (item && item.kind === 'file') {
      const file = item.getAsFile?.();
      if (file) return normalizePastedFile(file);
    }
  }
  return null;
}

export function validateChatUploadFile(file, { maxBytes = MAX_CHAT_UPLOAD_BYTES } = {}) {
  if (!file) return { ok: false, isImage: false, error: 'Không tìm thấy tệp.' };
  const isImage = isChatImageFile(file);
  if (!isImage && !CHAT_ALLOWED_FILE_EXT_RE.test(String(file.name || ''))) {
    return {
      ok: false,
      isImage: false,
      error: 'Định dạng tệp chưa được hỗ trợ (hỗ trợ ảnh, PDF, Word, Excel, PowerPoint, TXT, ZIP/RAR/7Z, MP3/WAV, MP4/WEBM).',
    };
  }
  if (Number(file.size) > maxBytes) {
    return {
      ok: false,
      isImage,
      error: isImage ? 'Ảnh quá lớn (tối đa 10MB).' : 'Tệp quá lớn (tối đa 10MB).',
    };
  }
  return { ok: true, isImage, error: '' };
}
