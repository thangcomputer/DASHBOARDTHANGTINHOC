import { DeviceEventEmitter, Platform, type ImageSourcePropType } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { clearAllRequestCaches } from '../utils/requestCache';
import { getMobileDeviceAuthFields } from '../utils/deviceRegistry';
import { syncServerClock } from '../utils/meetJoin';

export type MobileApiTokens = {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
};

export type MobileStoredSession<TUser> = {
  tokens: MobileApiTokens;
  user: TUser;
};

export class MobileApiError extends Error {
  status: number;
  code?: string;
  currentXp?: number;
  needXp?: number;
  remainingAttempts?: number;
  maxAttempts?: number;
  retryAfterSeconds?: number;
  lockDurationSeconds?: number;
  questionQuota?: unknown;
  imageQuota?: unknown;

  constructor(
    message: string,
    status: number,
    code?: string,
    extra?: {
      currentXp?: number;
      needXp?: number;
      remainingAttempts?: number;
      maxAttempts?: number;
      retryAfterSeconds?: number;
      lockDurationSeconds?: number;
      questionQuota?: unknown;
      imageQuota?: unknown;
    },
  ) {
    super(message);
    this.name = 'MobileApiError';
    this.status = status;
    this.code = code;
    if (typeof extra?.currentXp === 'number') this.currentXp = extra.currentXp;
    if (typeof extra?.needXp === 'number') this.needXp = extra.needXp;
    if (typeof extra?.remainingAttempts === 'number') this.remainingAttempts = extra.remainingAttempts;
    if (typeof extra?.maxAttempts === 'number') this.maxAttempts = extra.maxAttempts;
    if (typeof extra?.retryAfterSeconds === 'number') this.retryAfterSeconds = extra.retryAfterSeconds;
    if (typeof extra?.lockDurationSeconds === 'number') this.lockDurationSeconds = extra.lockDurationSeconds;
    if (extra?.questionQuota !== undefined) this.questionQuota = extra.questionQuota;
    if (extra?.imageQuota !== undefined) this.imageQuota = extra.imageQuota;
  }
}

export const MOBILE_NETWORK_STATUS_EVENT = 'mobile:network-status';
const DEFAULT_PRODUCTION_API_BASE_URL = 'https://dashboard.giasutinhoc24h.com';
const sessionStorageKey = 'thang-tin-hoc.mobile-session.v1';
const API_REQUEST_TIMEOUT_MS = 20_000;
let lastNetworkOnline = true;
let tokens: MobileApiTokens | null = null;
let csrfToken: string | null = null;
let csrfInflight: Promise<string> | null = null;
let refreshPromise: Promise<void> | null = null;
let cachedSession: MobileStoredSession<unknown> | null | undefined;

function readWebSession<TUser>() {
  let stored = globalThis.localStorage.getItem(sessionStorageKey);
  if (!stored) {
    stored = globalThis.sessionStorage.getItem(sessionStorageKey);
    if (stored) {
      globalThis.localStorage.setItem(sessionStorageKey, stored);
      globalThis.sessionStorage.removeItem(sessionStorageKey);
    }
  }
  if (!stored) return null;
  const session = JSON.parse(stored) as MobileStoredSession<TUser>;
  if (!session.user || !session.tokens?.accessToken || !session.tokens?.refreshToken || !session.tokens?.sessionId) {
    throw new Error('Dữ liệu phiên đăng nhập trong trình duyệt không hợp lệ.');
  }
  return session;
}

async function persistSessionTokens(nextTokens: MobileApiTokens) {
  if (cachedSession) {
    cachedSession = { ...cachedSession, tokens: nextTokens };
  }
  if (Platform.OS === 'web') {
    const session = readWebSession<unknown>();
    if (session) {
      const updated = { ...session, tokens: nextTokens };
      cachedSession = updated;
      globalThis.localStorage.setItem(sessionStorageKey, JSON.stringify(updated));
    }
    return;
  }
  const stored = await SecureStore.getItemAsync(sessionStorageKey);
  if (!stored) return;
  const session = JSON.parse(stored) as MobileStoredSession<unknown>;
  const updated = { ...session, tokens: nextTokens };
  cachedSession = updated;
  await SecureStore.setItemAsync(sessionStorageKey, JSON.stringify(updated));
}

function isLocalDevHostname(hostname: string) {
  const host = hostname.trim().toLowerCase();
  return host === 'localhost'
    || host === '127.0.0.1'
    || host === '::1'
    || /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host)
    || /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)
    || /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(host);
}

export function getMobileApiBaseUrl() {
  const configuredBaseUrl = String(process.env.EXPO_PUBLIC_MOBILE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (__DEV__ && Platform.OS === 'web') {
    const webHost = globalThis.location?.hostname;
    if (configuredBaseUrl) {
      try {
        const parsed = new URL(configuredBaseUrl);
        if (webHost && isLocalDevHostname(parsed.hostname)) {
          parsed.hostname = webHost;
        }
        return parsed.origin;
      } catch {
        // fallback below
      }
    }
    return `http://${webHost || 'localhost'}:5000`;
  }
  if (configuredBaseUrl) return configuredBaseUrl;
  if (!__DEV__) return DEFAULT_PRODUCTION_API_BASE_URL;
  throw new Error('Chưa cấu hình EXPO_PUBLIC_MOBILE_API_BASE_URL cho ứng dụng mobile.');
}

export function resolveMobilePublicUrl(value: string) {
  const path = value.trim();
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  return new URL(path, `${getMobileApiBaseUrl()}/`).toString();
}

const MOBILE_PUBLIC_UPLOAD_PREFIXES = [
  '/uploads/logo/',
  '/uploads/favicon/',
  '/uploads/popup/',
  '/uploads/images/',
  '/uploads/avatars/',
  '/uploads/invoice_logo/',
  '/uploads/feed/',
  '/uploads/blog/',
  '/uploads/center-info/',
];

const MOBILE_LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1']);

export function resolveMobileProtectedUrl(value: string): string {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';

  let apiUrl: URL;
  try {
    apiUrl = new URL(getMobileApiBaseUrl());
  } catch {
    return resolveMobilePublicUrl(trimmed);
  }

  let targetUrl: URL;
  try {
    if (/^https?:\/\//i.test(trimmed)) {
      targetUrl = new URL(trimmed);
    } else if (trimmed.startsWith('/') || /^uploads\//i.test(trimmed)) {
      const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
      targetUrl = new URL(normalizedPath, `${apiUrl.origin}/`);
    } else {
      targetUrl = new URL(`https://${trimmed}`);
    }
  } catch {
    return trimmed;
  }

  if (
    targetUrl.pathname.startsWith('/uploads/')
    && MOBILE_LOOPBACK_HOSTS.has(targetUrl.hostname.toLowerCase())
    && !MOBILE_LOOPBACK_HOSTS.has(apiUrl.hostname.toLowerCase())
  ) {
    targetUrl = new URL(`${targetUrl.pathname}${targetUrl.search}${targetUrl.hash}`, `${apiUrl.origin}/`);
  }

  if (targetUrl.origin === apiUrl.origin && targetUrl.pathname.startsWith('/uploads/')) {
    const isPublicUpload = MOBILE_PUBLIC_UPLOAD_PREFIXES.some(
      (prefix) => targetUrl.pathname === prefix.slice(0, -1) || targetUrl.pathname.startsWith(prefix),
    );
    const accessToken = tokens?.accessToken;
    if (!isPublicUpload && accessToken && !targetUrl.searchParams.has('access_token')) {
      targetUrl.searchParams.set('access_token', accessToken);
    }
  }

  return targetUrl.toString();
}

export function getMobileImageSource(value: string): ImageSourcePropType {
  const raw = String(value || '').trim();
  let imageUrl: URL;
  let apiUrl: URL;
  try {
    apiUrl = new URL(getMobileApiBaseUrl());
    imageUrl = new URL(raw, `${apiUrl.origin}/`);
  } catch {
    return { uri: raw };
  }
  if (!/^https?:$/.test(imageUrl.protocol)) return { uri: raw };
  const accessToken = tokens?.accessToken;
  const isProtectedUpload = imageUrl.origin === apiUrl.origin && imageUrl.pathname.startsWith('/uploads/');

  if (!accessToken || !isProtectedUpload) return { uri: imageUrl.toString() };
  if (Platform.OS === 'web') {
    imageUrl.searchParams.set('access_token', accessToken);
    return { uri: imageUrl.toString() };
  }
  return {
    uri: imageUrl.toString(),
    headers: { Authorization: `Bearer ${accessToken}` },
  };
}

function apiUrl(path: string) {
  const baseUrl = getMobileApiBaseUrl();
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${baseUrl}${normalized.startsWith('/api/') || normalized === '/api' ? normalized : `/api${normalized}`}`;
}

async function fetchWithTimeout(url: string, init: RequestInit) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), API_REQUEST_TIMEOUT_MS);
  const reqStartMs = Date.now();
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    if (!lastNetworkOnline) {
      lastNetworkOnline = true;
      DeviceEventEmitter.emit(MOBILE_NETWORK_STATUS_EVENT, { online: true });
    }
    const serverTimeHeader = response.headers?.get?.('X-Server-Time');
    const serverMs = serverTimeHeader ? Number(serverTimeHeader) : Date.parse(response.headers?.get?.('Date') || '');
    if (Number.isFinite(serverMs)) {
      syncServerClock(serverMs, Date.now() - reqStartMs);
    }
    return response;
  } catch (error) {
    if (controller.signal.aborted) {
      if (lastNetworkOnline) {
        lastNetworkOnline = false;
        DeviceEventEmitter.emit(MOBILE_NETWORK_STATUS_EVENT, { online: false });
      }
      throw new MobileApiError('Máy chủ phản hồi quá lâu. Vui lòng thử lại.', 0, 'NETWORK_TIMEOUT');
    }
    if (error instanceof TypeError) {
      if (lastNetworkOnline) {
        lastNetworkOnline = false;
        DeviceEventEmitter.emit(MOBILE_NETWORK_STATUS_EVENT, { online: false });
      }
      throw new MobileApiError(
        'Không thể kết nối máy chủ. Hãy kiểm tra Internet và thử lại.',
        0,
        'NETWORK_UNAVAILABLE',
      );
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

const BUSINESS_MESSAGE_STATUSES = new Set([400, 402, 403, 404, 409, 422]);

function getSafeApiErrorMessage(status: number, payload: Record<string, unknown>) {
  if (status === 0) return 'Không thể kết nối máy chủ. Hãy kiểm tra Internet và thử lại.';
  const serverMessage = typeof payload.message === 'string' ? payload.message.trim() : '';
  if (payload.publicMessage === true && serverMessage) return serverMessage;
  if (payload.code === 'DEVICE_CONFLICT' && serverMessage) return serverMessage;
  if (payload.code === 'DEVICE_NOT_REGISTERED_LIMIT_REACHED' && serverMessage) return serverMessage;
  if (payload.code === 'SUBSCRIPTION_EXPIRED') return 'Tài khoản đã hết hạn. Vui lòng gia hạn để tiếp tục học.';
  if (status === 403) {
    if (payload.code === 'NEEDS_RE_ENROLL') {
      return 'Tài khoản học viên không còn khóa học đang học. Vui lòng liên hệ trung tâm để được hỗ trợ đăng ký khóa mới.';
    }
    if (payload.code === 'MOBILE_ROLE_NOT_ALLOWED') {
      return 'Vai trò đã chọn chưa được hỗ trợ trên ứng dụng mobile.';
    }
    if (payload.code === 'CSRF_INVALID') {
      return 'Phiên bảo mật đã hết hạn. Vui lòng tải lại ứng dụng rồi thử lại.';
    }
    if (serverMessage === 'Tài khoản không thể đăng nhập. Vui lòng liên hệ quản trị.') {
      return 'Tài khoản hiện không thể đăng nhập. Vui lòng liên hệ quản trị.';
    }
  }
  if (BUSINESS_MESSAGE_STATUSES.has(status) && serverMessage) return serverMessage;
  if (status === 400) return 'Yêu cầu chưa hợp lệ. Vui lòng kiểm tra thông tin và thử lại.';
  if (status === 401) return 'Thông tin đăng nhập hoặc phiên làm việc không hợp lệ.';
  if (status === 403) return 'Bạn không có quyền thực hiện thao tác này.';
  if (status === 404) return 'Không tìm thấy nội dung yêu cầu.';
  if (status === 409) return 'Dữ liệu vừa thay đổi. Vui lòng tải lại và thử lại.';
  if (status === 422) return 'Thông tin chưa hợp lệ. Vui lòng kiểm tra và thử lại.';
  if (status === 429) return 'Bạn thao tác quá nhanh. Vui lòng chờ một chút rồi thử lại.';
  if (status >= 500) return 'Máy chủ đang gặp sự cố. Vui lòng thử lại sau.';
  return 'Không thể hoàn tất yêu cầu. Vui lòng thử lại.';
}

function isMutating(method: string) {
  return !['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase());
}

async function parseResponse(response: Response) {
  const text = await response.text();
  let payload: Record<string, unknown> = {};
  if (text) {
    try {
      payload = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new MobileApiError('Máy chủ trả về dữ liệu không hợp lệ.', response.status);
    }
  }
  if (!response.ok || payload.success === false) {
    throw new MobileApiError(
      getSafeApiErrorMessage(response.status, payload),
      response.status,
      typeof payload.code === 'string' ? payload.code : undefined,
      {
        currentXp: typeof payload.currentXp === 'number' ? payload.currentXp : undefined,
        needXp: typeof payload.needXp === 'number' ? payload.needXp : undefined,
        remainingAttempts: typeof payload.remainingAttempts === 'number' ? payload.remainingAttempts : undefined,
        maxAttempts: typeof payload.maxAttempts === 'number' ? payload.maxAttempts : undefined,
        retryAfterSeconds: typeof payload.retryAfterSeconds === 'number' ? payload.retryAfterSeconds : undefined,
        lockDurationSeconds: typeof payload.lockDurationSeconds === 'number' ? payload.lockDurationSeconds : undefined,
        questionQuota: payload.questionQuota,
        imageQuota: payload.imageQuota,
      },
    );
  }
  return payload;
}

function cookieHeader(token: string) {
  return Platform.OS === 'web' ? undefined : `csrf_token=${token}`;
}

async function getCsrfToken() {
  if (csrfToken) return csrfToken;
  if (csrfInflight) return csrfInflight;
  csrfInflight = (async () => {
    const response = await fetchWithTimeout(apiUrl('/auth/csrf-token'), {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'application/json', 'X-Client-Platform': 'mobile' },
    });
    const payload = await parseResponse(response);
    const token = typeof payload.csrfToken === 'string' ? payload.csrfToken : '';
    if (!token) throw new Error('Máy chủ không cấp CSRF token cho ứng dụng mobile.');
    csrfToken = token;
    return token;
  })().finally(() => {
    csrfInflight = null;
  });
  return csrfInflight;
}

const MOBILE_SESSION_REPLACED_CODES = new Set([
  'SESSION_REVOKED',
  'TOKEN_VERSION_MISMATCH',
  'REFRESH_REPLAY',
  'REFRESH_REUSE',
  'TOKEN_REVOKED',
]);

const MOBILE_FATAL_AUTH_CODES = new Set([
  ...MOBILE_SESSION_REPLACED_CODES,
  'ACCOUNT_LOCKED',
  'ACCOUNT_DISABLED',
  'USER_NOT_FOUND',
  'DEVICE_CONFLICT',
  'DEVICE_NOT_REGISTERED_LIMIT_REACHED',
  'DEVICE_REFRESH_UNREGISTERED',
  'DEVICE_PROOF_INVALID',
]);

function getCachedDeviceScope() {
  const rawUser = cachedSession?.user;
  if (!rawUser || typeof rawUser !== 'object') return null;
  const userObj = rawUser as { role?: unknown; phone?: unknown; email?: unknown };
  const role = typeof userObj.role === 'string' ? userObj.role : '';
  const identifier = typeof userObj.phone === 'string' && userObj.phone.trim()
    ? userObj.phone.trim().toLowerCase()
    : (typeof userObj.email === 'string' && userObj.email.trim() ? userObj.email.trim().toLowerCase() : '');
  return role || identifier ? { role, identifier } : null;
}

async function rotateTokens() {
  if (!tokens?.refreshToken) throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
  if (refreshPromise) return refreshPromise;

  const sentRefreshToken = tokens.refreshToken;
  const sentAccessToken = tokens.accessToken;
  const sentSessionId = tokens.sessionId;

  refreshPromise = (async () => {
    try {
      const device = await getMobileDeviceAuthFields(getCachedDeviceScope());
      const sendRefresh = async (forceCsrf = false) => {
        if (forceCsrf) csrfToken = null;
        const csrf = await getCsrfToken();
        const headers: Record<string, string> = {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrf,
          'X-Client-Platform': 'mobile',
        };
        const cookie = cookieHeader(csrf);
        if (cookie) headers.Cookie = cookie;
        return fetchWithTimeout(apiUrl('/auth/refresh'), {
          method: 'POST',
          credentials: 'include',
          headers,
          body: JSON.stringify({
            refreshToken: sentRefreshToken,
            deviceKey: device.deviceKey,
            deviceFingerprint: device.deviceFingerprint,
            deviceSecret: device.deviceSecret,
            platform: Platform.OS === 'web' ? 'web' : Platform.OS,
          }),
        });
      };

      let response = await sendRefresh(false);
      if (response.status === 403) {
        let errPayload: Record<string, unknown> | null = null;
        try {
          errPayload = await response.clone().json() as Record<string, unknown>;
        } catch {
          errPayload = null;
        }
        if (errPayload?.code === 'CSRF_INVALID') {
          response = await sendRefresh(true);
        }
      }

      const payload = await parseResponse(response);
      if (typeof payload.accessToken !== 'string' || typeof payload.refreshToken !== 'string') {
        throw new Error('Phản hồi làm mới phiên không hợp lệ.');
      }
      tokens = {
        accessToken: payload.accessToken,
        refreshToken: payload.refreshToken,
        sessionId: typeof payload.sessionId === 'string' ? payload.sessionId : sentSessionId,
      };
      DeviceEventEmitter.emit('mobile:tokens-updated');
      await persistSessionTokens(tokens);
    } catch (error) {
      if (Platform.OS === 'web') {
        try {
          const latest = readWebSession<unknown>();
          if (latest?.tokens?.refreshToken && latest.tokens.refreshToken !== sentRefreshToken) {
            tokens = latest.tokens;
            cachedSession = latest;
            DeviceEventEmitter.emit('mobile:tokens-updated');
            return;
          }
        } catch { /* ignore */ }
      }
      const isFatal = error instanceof MobileApiError && (
        (Boolean(error.code) && MOBILE_FATAL_AUTH_CODES.has(error.code as string))
        || (error.status === 401 && error.code !== 'CSRF_INVALID')
      );
      if (isFatal) {
        const isReplaced = Boolean(error.code && MOBILE_SESSION_REPLACED_CODES.has(error.code));
        await clearMobileSession();
        if (isReplaced) {
          DeviceEventEmitter.emit('mobile:session-replaced', { token: sentAccessToken });
        } else {
          DeviceEventEmitter.emit('mobile:session-expired');
        }
      }
      throw error;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

export async function refreshMobileSessionTokens() {
  return rotateTokens();
}

async function request(
  path: string,
  init: RequestInit,
  withAuth: boolean,
  canRefresh: boolean,
  csrfRetried = false,
): Promise<Record<string, unknown>> {
  const method = init.method || 'GET';
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  headers.set('X-Client-Platform', 'mobile');
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (withAuth && tokens?.accessToken) headers.set('Authorization', `Bearer ${tokens.accessToken}`);

  if (isMutating(method)) {
    const csrf = await getCsrfToken();
    headers.set('X-CSRF-Token', csrf);
    const cookie = cookieHeader(csrf);
    if (cookie) headers.set('Cookie', cookie);
  }

  const response = await fetchWithTimeout(apiUrl(path), {
    ...init,
    method,
    headers,
    credentials: 'include',
  });
  if (response.status === 403 && isMutating(method) && !csrfRetried) {
    let payload: Record<string, unknown> | null = null;
    try {
      payload = await response.clone().json() as Record<string, unknown>;
    } catch {
      payload = null;
    }
    if (payload?.code === 'CSRF_INVALID') {
      csrfToken = null;
      return request(path, init, withAuth, canRefresh, true);
    }
  }
  if (response.status === 401 && withAuth) {
    let errCode = '';
    try {
      const errPayload = await response.clone().json() as Record<string, unknown>;
      if (typeof errPayload?.code === 'string') errCode = errPayload.code;
    } catch {
      errCode = '';
    }
    if (errCode && MOBILE_SESSION_REPLACED_CODES.has(errCode)) {
      const failedAccess = tokens?.accessToken;
      await clearMobileSession();
      DeviceEventEmitter.emit('mobile:session-replaced', { token: failedAccess });
      return parseResponse(response);
    }
    if (canRefresh && tokens?.refreshToken) {
      await rotateTokens();
      return request(path, init, withAuth, false, csrfRetried);
    }
  }
  if (response.status === 403) {
    try {
      const payload = await response.clone().json() as Record<string, unknown>;
      if (payload?.code === 'SUBSCRIPTION_EXPIRED') DeviceEventEmitter.emit('mobile:subscription-expired');
    } catch { /* ignore */ }
  }
  return parseResponse(response);
}

export function setMobileApiTokens(value: MobileApiTokens | null) {
  tokens = value;
}

export function getMobileApiTokens() {
  return tokens;
}

export async function saveMobileSession<TUser>(session: MobileStoredSession<TUser>) {
  if (tokens?.sessionId !== session.tokens.sessionId) {
    clearAllRequestCaches();
  }
  cachedSession = session as MobileStoredSession<unknown>;
  if (Platform.OS === 'web') {
    globalThis.localStorage.setItem(sessionStorageKey, JSON.stringify(session));
    tokens = session.tokens;
    return;
  }
  await SecureStore.setItemAsync(sessionStorageKey, JSON.stringify(session));
  tokens = session.tokens;
}

export async function loadMobileSession<TUser>() {
  if (cachedSession !== undefined) {
    if (cachedSession) tokens = cachedSession.tokens;
    return cachedSession as MobileStoredSession<TUser> | null;
  }
  if (Platform.OS === 'web') {
    const session = readWebSession<TUser>();
    cachedSession = session as MobileStoredSession<unknown> | null;
    if (session) tokens = session.tokens;
    return session;
  }
  const stored = await SecureStore.getItemAsync(sessionStorageKey);
  if (!stored) {
    cachedSession = null;
    return null;
  }
  const session = JSON.parse(stored) as MobileStoredSession<TUser>;
  if (!session.user || !session.tokens?.accessToken || !session.tokens?.refreshToken || !session.tokens?.sessionId) {
    throw new Error('Dữ liệu phiên mobile lưu trên thiết bị không hợp lệ.');
  }
  cachedSession = session as MobileStoredSession<unknown>;
  tokens = session.tokens;
  return session;
}

export async function clearMobileSession() {
  tokens = null;
  csrfToken = null;
  cachedSession = undefined;
  clearAllRequestCaches();
  if (Platform.OS === 'web') {
    globalThis.sessionStorage.removeItem(sessionStorageKey);
    globalThis.localStorage.removeItem(sessionStorageKey);
    return;
  }
  await SecureStore.deleteItemAsync(sessionStorageKey);
}

const inflightGets = new Map<string, Promise<unknown>>();

export async function mobileApiRequest<TPayload = Record<string, unknown>>(
  path: string,
  init: RequestInit = {},
  withAuth = true,
): Promise<TPayload> {
  const method = String(init.method || 'GET').toUpperCase();
  const canShare = (method === 'GET' || method === 'HEAD') && !init.body && !init.signal;
  if (!canShare) return await request(path, init, withAuth, true) as TPayload;

  let headerKey = '';
  try { headerKey = JSON.stringify(init.headers || {}); } catch { headerKey = ''; }
  const key = `${method} ${path} auth:${withAuth ? (tokens?.accessToken || '') : ''} headers:${headerKey}`;
  const existing = inflightGets.get(key);
  if (existing) return await existing as TPayload;

  const pending = request(path, init, withAuth, true).finally(() => {
    if (inflightGets.get(key) === pending) inflightGets.delete(key);
  });
  inflightGets.set(key, pending);
  return await pending as TPayload;
}
