import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const KEY_ID = 'cms_registered_device_key_v1';
const KEY_SECRET = 'cms_registered_device_secret_v1';

export type DeviceAuthScope = {
  role?: string | null;
  identifier?: string | null;
};

function buildScopedSecretKey(scope?: DeviceAuthScope | null): string {
  if (!scope) return '';
  const role = String(scope.role || '').trim().toLowerCase();
  const identifier = String(scope.identifier || '').trim().toLowerCase();
  if (!identifier) return '';
  const raw = `${KEY_SECRET}:${role || 'user'}:${identifier}`;
  // expo-secure-store allows alphanumeric, '.', '-', and '_' on native platforms.
  return Platform.OS === 'web' ? raw : raw.replace(/[^a-zA-Z0-9._-]/g, '_');
}

async function read(key: string): Promise<string> {
  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
    return localStorage.getItem(key) || '';
  }
  return (await SecureStore.getItemAsync(key)) || '';
}

async function write(key: string, value: string) {
  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
    localStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

function randomId() {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj?.randomUUID) return cryptoObj.randomUUID();
  return `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

let cachedDeviceKey: string | null = null;
const cachedSecrets = new Map<string, string>();

/** Định danh ổn định trên máy + khóa bí mật do server cấp lần đăng ký đầu. */
export async function getMobileDeviceAuthFields(scope?: DeviceAuthScope | null) {
  const scopedKey = buildScopedSecretKey(scope);
  const needKey = !cachedDeviceKey;
  const hasScopedCache = !scopedKey || cachedSecrets.has(scopedKey);
  const hasDefaultCache = cachedSecrets.has(KEY_SECRET);

  const [readKey, readScoped, readDefault] = await Promise.all([
    needKey ? read(KEY_ID) : Promise.resolve(cachedDeviceKey!),
    scopedKey && !hasScopedCache ? read(scopedKey) : Promise.resolve(scopedKey ? (cachedSecrets.get(scopedKey) || '') : ''),
    !hasDefaultCache ? read(KEY_SECRET) : Promise.resolve(cachedSecrets.get(KEY_SECRET) || ''),
  ]);

  let deviceKey = readKey;
  if (!deviceKey) {
    deviceKey = randomId();
    await write(KEY_ID, deviceKey);
  }
  cachedDeviceKey = deviceKey;
  if (scopedKey && readScoped) cachedSecrets.set(scopedKey, readScoped);
  if (readDefault) cachedSecrets.set(KEY_SECRET, readDefault);

  const deviceSecret = (scopedKey ? (readScoped || cachedSecrets.get(scopedKey) || '') : '')
    || (readDefault || cachedSecrets.get(KEY_SECRET) || '');
  return { deviceKey, deviceFingerprint: deviceKey, deviceSecret };
}

export async function rememberMobileDeviceSecret(secret?: string | null, scope?: DeviceAuthScope | null) {
  if (!secret) return;
  const value = String(secret);
  cachedSecrets.set(KEY_SECRET, value);
  await write(KEY_SECRET, value);
  const scopedKey = buildScopedSecretKey(scope);
  if (scopedKey) {
    cachedSecrets.set(scopedKey, value);
    await write(scopedKey, value);
  }
}
