import type { ImageSourcePropType } from 'react-native';
import { getMobileImageSource, resolveMobilePublicUrl } from '../services/apiClient';

const BUILTIN_DEFAULT_AVATAR_RE = /^\/?avatars\/(student|teacher|admin|staff|support)(\.[a-z0-9]+)?$/i;

export function hasCustomAvatarUri(avatarUri?: string): boolean {
  const raw = String(avatarUri || '').trim();
  if (!raw || BUILTIN_DEFAULT_AVATAR_RE.test(raw)) return false;
  if (/^https?:\/\/[^/]+\/avatars\/(student|teacher|admin|staff|support)(\.[a-z0-9]+)?$/i.test(raw)) {
    return false;
  }
  return Boolean(/^(https?:\/\/|data:image\/)/i.test(raw) || raw.startsWith('/uploads/'));
}

export function getAvatarInitials(name?: string, fallback = '?'): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return fallback;
  return parts
    .slice(-2)
    .map((part) => part[0] || '')
    .join('')
    .toUpperCase() || fallback;
}

export function getContactAvatarSource(
  _role?: string,
  _adminRole?: string | null,
  avatarUri?: string,
): ImageSourcePropType | undefined {
  if (!hasCustomAvatarUri(avatarUri)) return undefined;
  const raw = String(avatarUri || '').trim();
  if (/^data:image\//i.test(raw)) return { uri: raw };
  return getMobileImageSource(resolveMobilePublicUrl(raw));
}

export function getRoleBadgeConfig(role?: string, adminRole?: string | null) {
  const ar = String(adminRole || '').toUpperCase();
  const r = String(role || '').toLowerCase();
  if (ar === 'SUPPORT' || r === 'support') {
    return { label: 'HT', bg: '#2563EB', ring: '#60A5FA' };
  }
  if (ar === 'STAFF' || r === 'staff' || r === 'recruitment') {
    return { label: 'NV', bg: '#475569', ring: '#94A3B8' };
  }
  if (r === 'teacher') {
    return { label: 'GV', bg: '#F59E0B', ring: '#FBBF24' };
  }
  if (r === 'student') {
    return { label: 'HV', bg: '#0EA5E9', ring: '#38BDF8' };
  }
  if (r === 'admin') {
    return { label: 'AD', bg: '#E11D48', ring: '#FB7185' };
  }
  if (r === 'group') {
    return { label: 'GR', bg: '#16A34A', ring: '#4ADE80' };
  }
  return { label: 'HT', bg: '#2563EB', ring: '#60A5FA' };
}
