import { Platform } from 'react-native';

export type MobileFormDataFileInput = {
  uri?: string | null;
  name: string;
  mimeType?: string | null;
  file?: Blob | null;
};

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function decodeBase64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/[\s=]+/g, '');
  const outputLength = Math.floor((clean.length * 3) / 4);
  const bytes = new Uint8Array(outputLength);
  let byteIndex = 0;

  for (let i = 0; i < clean.length; i += 4) {
    const c0 = BASE64_CHARS.indexOf(clean[i] || '');
    const c1 = BASE64_CHARS.indexOf(clean[i + 1] || '');
    const c2 = i + 2 < clean.length ? BASE64_CHARS.indexOf(clean[i + 2]) : -1;
    const c3 = i + 3 < clean.length ? BASE64_CHARS.indexOf(clean[i + 3]) : -1;
    if (c0 < 0 || c1 < 0) break;

    bytes[byteIndex++] = (c0 << 2) | (c1 >> 4);
    if (c2 >= 0 && byteIndex < outputLength) {
      bytes[byteIndex++] = ((c1 & 0x0f) << 4) | (c2 >> 2);
    }
    if (c3 >= 0 && byteIndex < outputLength) {
      bytes[byteIndex++] = ((c2 & 0x03) << 6) | c3;
    }
  }

  return byteIndex === bytes.length ? bytes : bytes.subarray(0, byteIndex);
}

function normalizeMimeType(mimeType?: string | null, fallback = 'application/octet-stream'): string {
  const raw = String(mimeType || '').trim().toLowerCase();
  if (!raw) return fallback;
  if (raw === 'image/jpg') return 'image/jpeg';
  return raw;
}

const ALLOWED_AVATAR_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif']);
const AVATAR_EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

export function normalizeAvatarUploadMeta(input: {
  name?: string | null;
  mimeType?: string | null;
}): { name: string; mimeType: string } {
  const rawMime = String(input.mimeType || '').trim().toLowerCase();
  const isHeicLike = rawMime === 'image/heic' || rawMime === 'image/heif';
  const normalizedMime = (!rawMime || isHeicLike)
    ? 'image/jpeg'
    : normalizeMimeType(rawMime, 'image/jpeg');

  const rawName = String(input.name || '').trim().split(/[\\/]/).pop() || '';
  const dotIndex = rawName.lastIndexOf('.');
  const rawBase = (dotIndex > 0 ? rawName.slice(0, dotIndex) : rawName)
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const rawExt = dotIndex >= 0 ? rawName.slice(dotIndex + 1).toLowerCase() : '';

  const extFromMime = AVATAR_EXT_BY_MIME[normalizedMime];
  const finalExt = extFromMime
    || (ALLOWED_AVATAR_EXTS.has(rawExt) ? (rawExt === 'jpeg' ? 'jpg' : rawExt) : 'jpg');
  const finalBase = rawBase || `avatar-${Date.now()}`;

  return {
    name: `${finalBase}.${finalExt}`,
    mimeType: normalizedMime,
  };
}

function normalizeNativeFileUri(uri: string): string {
  const trimmed = String(uri || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) {
    return `file://${trimmed}`;
  }
  return trimmed;
}

async function readNativeFileBytes(uri: string): Promise<Uint8Array> {
  const trimmed = String(uri || '').trim();
  if (trimmed.startsWith('data:')) {
    const commaIdx = trimmed.indexOf(',');
    if (commaIdx < 0) {
      throw new Error('Không đọc được dữ liệu ảnh base64.');
    }
    const header = trimmed.slice(0, commaIdx);
    const payload = trimmed.slice(commaIdx + 1);
    if (/;base64/i.test(header)) {
      return decodeBase64ToBytes(payload);
    }
    const decoded = decodeURIComponent(payload);
    const utf8 = new Uint8Array(decoded.length);
    for (let i = 0; i < decoded.length; i += 1) {
      utf8[i] = decoded.charCodeAt(i) & 0xff;
    }
    return utf8;
  }

  const { File: ExpoFile } = await import('expo-file-system');
  const normalized = normalizeNativeFileUri(trimmed);
  let bytes: Uint8Array;
  try {
    bytes = await new ExpoFile(normalized).bytes();
  } catch (firstErr) {
    const encoded = encodeURI(normalized);
    if (encoded !== normalized) {
      bytes = await new ExpoFile(encoded).bytes();
    } else {
      throw firstErr;
    }
  }
  return bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
}

export async function appendMobileFormDataFile(
  formData: FormData,
  fieldName: string,
  input: MobileFormDataFileInput,
): Promise<void> {
  const safeName = String(input.name || '').trim() || `upload-${Date.now()}`;
  const safeMime = normalizeMimeType(input.mimeType);

  if (Platform.OS === 'web') {
    if (input.file) {
      formData.append(fieldName, input.file, safeName);
      return;
    }
    const webUri = String(input.uri || '').trim();
    if (webUri) {
      const res = await fetch(webUri);
      const blob = await res.blob();
      formData.append(fieldName, blob, safeName);
      return;
    }
    throw new Error('Không đọc được tệp đã chọn. Vui lòng chọn lại.');
  }

  if (input.file && typeof Blob !== 'undefined' && input.file instanceof Blob) {
    formData.append(fieldName, input.file, safeName);
    return;
  }

  const safeUri = String(input.uri || '').trim();
  if (!safeUri) {
    throw new Error('Không tìm thấy đường dẫn tệp để tải lên.');
  }

  const useLegacyRnFetch = process.env.EXPO_PUBLIC_USE_RN_FETCH === '1'
    || process.env.EXPO_PUBLIC_USE_RN_FETCH === 'true';

  if (useLegacyRnFetch) {
    const legacyPart = {
      uri: safeUri,
      name: safeName,
      type: safeMime,
    } as unknown as Blob;
    formData.append(fieldName, legacyPart);
    return;
  }

  let cachedPromise: Promise<Uint8Array> | null = null;
  const expoFilePart = {
    name: safeName,
    type: safeMime,
    bytes: () => {
      if (!cachedPromise) {
        cachedPromise = readNativeFileBytes(safeUri).catch((err) => {
          cachedPromise = null;
          throw err;
        });
      }
      return cachedPromise;
    },
  };
  formData.append(fieldName, expoFilePart as unknown as Blob);
}
