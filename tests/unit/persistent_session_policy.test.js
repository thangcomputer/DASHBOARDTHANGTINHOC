'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const read = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');

test('Backend keeps tokens and sessions persistent with sliding expiry while preserving concurrent kick', () => {
  const authRoutes = read('routes/authRoutes.js');
  assert.ok(authRoutes.includes("process.env.JWT_EXPIRES_IN || '7d'"), 'access token default should be 7d');
  assert.ok(authRoutes.includes("process.env.JWT_REFRESH_EXPIRES_IN || '3650d'"), 'refresh token default should be 3650d');
  assert.ok(authRoutes.includes('400 * 24 * 60 * 60 * 1000'), 'device proof cookie renews for 400 days');
  assert.ok(
    authRoutes.includes('if (decoded.dsid) deviceSessionService.touchDeviceSession(decoded.dsid, req);'),
    'student/teacher web refresh must slide device session expiry',
  );
  assert.ok(
    authRoutes.includes('Math.min(expSec, 30 * 86400)'),
    'rotated refresh blacklist TTL should be capped at 30d to avoid 10y memory growth',
  );
  assert.ok(
    authRoutes.includes('async function confirmOrKickActiveSession'),
    'concurrent 2-device kick helper must remain active',
  );
  assert.ok(
    authRoutes.includes('req.fixedDeviceClaim?.deviceSecret || (!req.body?.deviceSecret && req.resolvedDeviceSecret)'),
    '/login/mobile must return resolved deviceSecret like /login/public',
  );

  const deviceService = read('services/deviceSessionService.js');
  assert.ok(deviceService.includes('const SESSION_TTL_DAYS = 3650;'), 'UserDeviceSession TTL must be 3650 days');
  assert.ok(
    deviceService.includes('expiresAt: new Date(now + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000)'),
    'touchDeviceSession must slide expiresAt forward',
  );

  const socketAuth = read('middleware/socketAuth.js');
  assert.ok(
    socketAuth.includes("Authentication error: Token expired"),
    'socketAuth must emit distinct Token expired error so clients silently refresh instead of logging out',
  );

  const envExample = read('.env.example');
  assert.ok(envExample.includes('JWT_EXPIRES_IN=7d'));
  assert.ok(envExample.includes('JWT_REFRESH_EXPIRES_IN=3650d'));
});

test('Web client disables inactivity auto-logout and handles cross-tab refresh safely', () => {
  const inactivity = read('client/src/utils/useInactivityTimer.js');
  assert.equal(inactivity.includes("onLogout('inactivity')"), false, 'inactivity timer must never auto-logout');
  assert.ok(inactivity.includes('export function useInactivityTimer()'), 'preserves exported hook signature');

  const api = read('client/src/services/api.js');
  assert.ok(api.includes('export const tryRefreshAccessToken = async'), 'exports tryRefreshAccessToken');
  assert.ok(api.includes('navigator.locks.request(`cms_auth_refresh_${role}`'), 'serializes cross-tab refresh with Web Locks');
  assert.ok(api.includes("body?.code === 'CSRF_INVALID'"), 'retries refresh once on CSRF_INVALID');
  assert.ok(api.includes("new CustomEvent('cms:tokens-updated'"), 'emits cms:tokens-updated after rotation');
  assert.ok(api.includes('if (refreshed?.transient || (!refreshed?.ok && !refreshed?.fatal))'), 'keeps session on transient 429/5xx');
  assert.ok(api.includes('localStorage.getItem(`${r}_refresh_token`)'), 'getRolePrefix recognizes refresh token');

  const app = read('client/src/App.jsx');
  assert.ok(app.includes("window.addEventListener('cms:tokens-updated', onTokensUpdated)"), 'App updates React session on token rotation');
  assert.ok(app.includes("localStorage.getItem(`${r}_refresh_token`)"), 'loadSession restores session if refresh token exists');
  assert.ok(app.includes('if (tokensCleared || isFatalAuth)'), 'restoreSession keeps session on transient errors');
  assert.ok(app.includes('const sessionHome = session'), 'AppRoutes computes sessionHome for authenticated users');
  assert.ok(app.includes('<Navigate to={sessionHome} replace />'), 'public login routes redirect authenticated users home');
  assert.ok(app.includes('isAdminSession ? <Navigate to="/admin" replace />'), '/admin/login redirects authenticated admin/staff to /admin');

  const dataSync = read('client/src/context/useDataSync.js');
  assert.equal(dataSync.includes('if (e.status === 401 && onLogout)'), false, 'useDataSync must not blindly invoke onLogout on 401');

  const socketCtx = read('client/src/context/SocketContext.jsx');
  assert.ok(socketCtx.includes("msg.includes('Token expired')"), 'SocketContext silently refreshes expired socket JWT');
  assert.ok(socketCtx.includes('tryRefreshAccessToken(token)'));

  const layout = read('client/src/components/DashboardLayout.jsx');
  assert.ok(layout.includes('void tryRefreshAccessToken()'), 'DashboardLayout uses shared safe refresh helper');
});

test('Mobile client fixes deviceSecret persistence, resilient refresh, and concurrent session-replaced kick', () => {
  const mockService = read('thang-tin-hoc-mobile/src/services/mockService.ts');
  assert.ok(
    mockService.includes('rememberMobileDeviceSecret(payload.data?.deviceSecret || payload.deviceSecret, deviceScope)'),
    'mobile signIn and OTP verify must save nested data.deviceSecret',
  );

  const apiClient = read('thang-tin-hoc-mobile/src/services/apiClient.ts');
  assert.ok(apiClient.includes('MOBILE_SESSION_REPLACED_CODES'), 'distinguishes concurrent kick codes');
  assert.ok(apiClient.includes("errPayload?.code === 'CSRF_INVALID'"), 'retries mobile refresh once on CSRF_INVALID');
  assert.ok(apiClient.includes("DeviceEventEmitter.emit('mobile:session-replaced', { token: sentAccessToken })"), 'emits session-replaced on concurrent kick');
  assert.equal(apiClient.includes('[401, 403, 404].includes(error.status)'), false, 'must never clear mobile session on transient 403/404');
  assert.ok(apiClient.includes('export async function refreshMobileSessionTokens()'), 'exports refreshMobileSessionTokens for socket recovery');

  const socketSvc = read('thang-tin-hoc-mobile/src/services/socketService.ts');
  assert.ok(socketSvc.includes("emitDeviceEvent('mobile:token-refresh-needed', { token })"), 'mobile socket requests refresh on expired token');

  const authCtx = read('thang-tin-hoc-mobile/src/app/AuthContext.tsx');
  assert.ok(authCtx.includes("'mobile:token-refresh-needed'"), 'AuthContext refreshes tokens on socket expiry signal');
  assert.ok(
    authCtx.includes('if (event?.token && currentAccess && currentAccess !== event.token) return;'),
    'AuthContext still transitions to login screen if apiClient already cleared revoked tokens',
  );
});
